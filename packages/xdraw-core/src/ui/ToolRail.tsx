import { useRef } from 'react';
import {
  Hand,
  Image as ImageIcon,
  MousePointer2,
  Paintbrush,
  PanelLeftClose,
  PanelLeftOpen,
  Type,
  Workflow,
} from 'lucide-react';
import { useEditorStore, useEditorStoreApi, usePortalContainer } from '../editor/context';
import { currentPage } from '../core/state/initial';
import { pickStyle } from '../core/model/style';
import { insertImageFile } from '../canvas/insertImage';
import { insertTextAtCenter } from './commands';
import { IconButton } from './primitives/IconButton';
import type { Edge, ShapeNode } from '../core/model/types';

/**
 * 左侧 48px 工具条，与侧栏同一表面。右缘 1px 线与其它区块分割同一条。
 * 按钮按语义分组、组间 1px 分隔线（v0.6 M4）：[选择/连线/抓手] | [文本/图片] | [格式刷]。
 * 全部映射既有路径，零新状态机：
 * - 选择：setTool(idle) 兜底复位（连带退出抓手）
 * - 抓手：切换 spaceDown（等效按住 Space；再点/Esc/选其他工具退出）
 * - 文本：commands 的 insert:text 同效（画布中心插文本节点）
 * - 图片：隐藏 file input → insertImageFile（与 TopBar 同效）
 * - 格式刷：与 TopBar 同一逻辑（单选吸取 stylePick，再点取消）
 */
/** 组间分割：与区块边界同一条 1px 线，拉通工具条全宽 */
function RailSeparator() {
  return (
    <div
      role="separator"
      data-rail-separator
      className="my-1 h-px w-full shrink-0 self-stretch"
      style={{ background: 'var(--border-default)' }}
    />
  );
}

export interface ToolRailProps {
  /** 形状库整体折叠态（App 持有）；底部 chevron 切换 */
  libraryCollapsed?: boolean;
  onToggleLibrary?: () => void;
}

export function ToolRail({ libraryCollapsed = false, onToggleLibrary }: ToolRailProps) {
  const tool = useEditorStore((s) => s.tool);
  const setTool = useEditorStore((s) => s.setTool);
  const spaceDown = useEditorStore((s) => s.spaceDown);
  const setSpaceDown = useEditorStore((s) => s.setSpaceDown);
  const selection = useEditorStore((s) => s.state.selection);
  const page = useEditorStore((s) => currentPage(s.state));
  const api = useEditorStoreApi();
  // 文本按钮「画布中心插入」的画布查询限定本编辑器根（多实例正确）
  const portalContainer = usePortalContainer();
  const imageRef = useRef<HTMLInputElement>(null);

  // 格式刷来源：恰有单选节点或单选边时可吸取（与 TopBar 同一判定）
  const brushSource: ShapeNode | Edge | undefined =
    selection.nodeIds.length === 1 && selection.edgeIds.length === 0
      ? page.nodes[selection.nodeIds[0]]
      : selection.nodeIds.length === 0 && selection.edgeIds.length === 1
        ? page.edges[selection.edgeIds[0]]
        : undefined;
  const stylePickActive = tool.name === 'stylePick';

  // 抓手是「spaceDown 开关」：切到其他工具即退出（Esc 由 useKeyboard 复位）
  const exitHand = () => {
    if (spaceDown) setSpaceDown(false);
  };

  return (
    <div
      data-testid="tool-rail"
      className="flex w-12 shrink-0 flex-col items-center gap-0.5 py-2"
      style={{
        background: 'var(--bg-sidebar)',
        color: 'var(--text-primary)',
        boxShadow: 'inset -1px 0 0 var(--border-default)',
      }}
    >
      <IconButton
        icon={<MousePointer2 size={16} />}
        label="选择"
        testid="rail-select"
        tooltipSide="right"
        active={tool.name === 'idle' && !spaceDown}
        onClick={() => {
          exitHand();
          setTool({ name: 'idle' });
        }}
      />
      <IconButton
        icon={<Workflow size={16} />}
        label="连线"
        title="连线工具：从节点本体或锚点拖出连线，可连续画多条（Esc 或点「选择」退出）"
        testid="rail-connector"
        tooltipSide="right"
        active={tool.name === 'connector'}
        onClick={() => {
          exitHand();
          setTool(tool.name === 'connector' ? { name: 'idle' } : { name: 'connector' });
        }}
      />
      <IconButton
        icon={<Hand size={16} />}
        label="抓手（等效按住 Space，Esc 退出）"
        testid="rail-hand"
        tooltipSide="right"
        active={spaceDown}
        onClick={() => setSpaceDown(!spaceDown)}
      />
      <RailSeparator />
      <IconButton
        icon={<Type size={16} />}
        label="文本"
        testid="rail-text"
        tooltipSide="right"
        onClick={() => {
          exitHand();
          insertTextAtCenter(api, portalContainer);
        }}
      />
      <IconButton
        icon={<ImageIcon size={16} />}
        label="图片"
        testid="rail-image"
        tooltipSide="right"
        onClick={() => {
          exitHand();
          imageRef.current?.click();
        }}
      />
      <RailSeparator />
      <IconButton
        icon={<Paintbrush size={16} />}
        label="格式刷"
        title="格式刷：吸取选中节点/边的样式，再点击目标应用（Esc 取消）"
        testid="rail-brush"
        tooltipSide="right"
        active={stylePickActive}
        disabled={!brushSource && !stylePickActive}
        onClick={() => {
          exitHand();
          if (stylePickActive) setTool({ name: 'idle' });
          else if (brushSource) setTool({ name: 'stylePick', style: pickStyle(brushSource) });
        }}
      />
      {onToggleLibrary && (
        <div className="mt-auto">
          <IconButton
            icon={libraryCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            label={libraryCollapsed ? '展开形状库' : '折叠形状库'}
            testid="rail-toggle-library"
            tooltipSide="right"
            active={libraryCollapsed}
            onClick={onToggleLibrary}
          />
        </div>
      )}
      <input
        ref={imageRef}
        type="file"
        accept="image/*"
        data-testid="rail-image-input"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void insertImageFile(api, file);
        }}
      />
    </div>
  );
}

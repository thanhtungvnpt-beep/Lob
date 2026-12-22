import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Factory as FactoryIcon,
  History,
  Home,
  LayoutGrid,
  Scale,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { ModuleTab, ProductionLine, Vendor } from '../types/ie';

interface SidebarNavProps {
  activeTab: ModuleTab;
  onChangeTab: (tab: ModuleTab) => void;
  vendors: Vendor[];
  lines: ProductionLine[];
  selectedVendorId: string;
  onSelectVendorJump: (vendorId: string) => void;
  unbalancedCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV: Array<{
  id: ModuleTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'overview', label: 'Tổng quan', icon: LayoutGrid },
  { id: 'lob', label: 'Quản lý LOB', icon: Scale },
  { id: 'simulation', label: 'Mô hình Line', icon: Activity },
  { id: 'balance', label: 'Biểu đồ cân bằng', icon: BarChart3 },
  { id: 'declaration', label: 'Khai báo kết quả', icon: ClipboardCheck },
  { id: 'ai-camera', label: 'Camera AI (Phase 2)', icon: Video },
  { id: 'mobile', label: 'Đo hiện trường (Mobile)', icon: Smartphone },
  { id: 'improvements', label: 'Lịch sử & Báo cáo', icon: History },
  { id: 'config', label: 'Cấu hình Line', icon: SlidersHorizontal },
  { id: 'optimization', label: 'Tối ưu hóa IE', icon: Sparkles },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onChangeTab,
  vendors,
  lines,
  selectedVendorId,
  onSelectVendorJump,
  unbalancedCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const [vendorsOpen, setVendorsOpen] = useState(true);

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white border-r border-slate-200 w-[240px] shrink-0">
      {/* Brand Lockup */}
      <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onChangeTab('lob');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 min-w-0 text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0">
            <FactoryIcon className="w-4 h-4" />
          </div>
          <div className="leading-tight min-w-0">
            <p className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
              VENDOR 360°
            </p>
            <p className="text-[10px] font-medium text-slate-500 whitespace-nowrap truncate">
              Line Balance Center
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1 rounded text-slate-500 hover:bg-slate-100"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        <nav className="space-y-0.5" aria-label="Main modules">
          {PRIMARY_NAV.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id || (id === 'declaration' && activeTab === 'timestudy');
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onChangeTab(id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Vendor Quick-Jump Tree (all 7 vendors) */}
        <div className="pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setVendorsOpen((v) => !v)}
            className="w-full px-2 py-1 flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase tracking-wider hover:text-slate-800"
          >
            <span>Vendor ({vendors.length})</span>
            {vendorsOpen ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>

          {vendorsOpen && (
            <div className="mt-1.5 space-y-0.5">
              {vendors.map((v) => {
                const count = lines.filter((l) => l.vendorId === v.id).length;
                const active = v.id === selectedVendorId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onSelectVendorJump(v.id);
                      onCloseMobile();
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-md flex items-center justify-between gap-2 text-xs transition-colors ${
                      active
                        ? 'bg-teal-50 text-[#0F766E] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                    }`}
                  >
                    <span className="truncate">{v.code}</span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom IE Optimization Callout */}
      <div className="p-3 border-t border-slate-200 bg-slate-50/70">
        <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <p className="text-xs font-bold text-slate-900">Phân tích & Đề xuất IE</p>
          <p className="text-[11px] text-slate-500 leading-snug">
            {unbalancedCount > 0
              ? `Phát hiện ${unbalancedCount} line có điểm nghẽn vượt Takt Time trên toàn hệ thống.`
              : 'Tất cả line đang vận hành ổn định trong ngưỡng Takt Time.'}
          </p>
          <button
            type="button"
            onClick={() => {
              onChangeTab('optimization');
              onCloseMobile();
            }}
            className="w-full py-1.5 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold transition-colors"
          >
            Xem kịch bản tối ưu →
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen shrink-0 z-20">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full shadow-xl">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  Info,
  Menu,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import {
  Factory,
  Model,
  ModuleTab,
  NotificationItem,
  ProductionLine,
  UserProfile,
  Vendor,
} from '../types/ie';

interface TopBarProps {
  activeTab: ModuleTab;
  vendors: Vendor[];
  factories: Factory[];
  models: Model[];
  lines: ProductionLine[];
  selectedVendorId: string;
  selectedFactoryId: string;
  selectedModelId: string;
  selectedLineId: string;
  selectedDate: string;
  onSelectVendor: (id: string) => void;
  onSelectFactory: (id: string) => void;
  onSelectModel: (id: string) => void;
  onSelectLine: (id: string) => void;
  onSelectDate: (date: string) => void;
  users: UserProfile[];
  currentUser: UserProfile;
  onSwitchUser: (userId: string) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onNotificationNavigate: (tab: ModuleTab) => void;
  onResetDemoData: () => void;
  onOpenMobileMenu: () => void;
  onOpenMobileField: () => void;
  dataSource: 'Demo' | 'Production';
}

const TAB_TITLES: Record<ModuleTab, { title: string; subtitle: string }> = {
  home: { title: 'LINE BALANCE CONTROL CENTER', subtitle: 'Trang chủ điều hành cân bằng chuyền & năng lực Vendor' },
  overview: { title: 'LINE BALANCE CONTROL CENTER', subtitle: 'Tổng quan hiệu suất toàn bộ 7 Vendor & 70 Line' },
  lob: { title: 'LINE BALANCE CONTROL CENTER', subtitle: 'Cân bằng chuyền sản xuất – Kiểm soát năng lực toàn bộ Vendor' },
  simulation: { title: '2D LINE SIMULATION', subtitle: 'Mô phỏng vận hành mặt bằng chuyền, WIP & điểm nghẽn thời gian thực' },
  balance: { title: 'YAMAZUMI & BALANCE CHARTS', subtitle: 'So sánh biểu đồ cân bằng & độ nhạy Takt Time' },
  declaration: { title: 'RESULT DECLARATION & TIME STUDY', subtitle: 'Khai báo sản lượng ca & phê duyệt CT chuẩn' },
  'ai-camera': { title: 'AI CAMERA TIME STUDY', subtitle: 'Phase 2A: Phân tích video thao tác công nhân & tạo bản đo nháp' },
  mobile: { title: 'FIELD IE MOBILE', subtitle: 'Phân hệ đo bấm giờ & quay video hiện trường cho kỹ sư IE' },
  timestudy: { title: 'TIME STUDY WORKFLOW', subtitle: 'Ghi nhận quan sát CT & quy trình duyệt đa cấp' },
  config: { title: 'LINE CONFIGURATION', subtitle: 'Cấu hình mục tiêu sản xuất, trạm, công đoạn & thiết bị' },
  optimization: { title: 'MANPOWER OPTIMIZATION', subtitle: 'Phân tích & mô phỏng kịch bản điều phối nhân lực' },
  improvements: { title: 'IMPROVEMENTS & AUDIT LOG', subtitle: 'Theo dõi Before/After, tổng hợp 7 Vendor & lịch sử kiểm toán' },
};

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  vendors,
  factories,
  models,
  lines,
  selectedVendorId,
  selectedFactoryId,
  selectedModelId,
  selectedLineId,
  selectedDate,
  onSelectVendor,
  onSelectFactory,
  onSelectModel,
  onSelectLine,
  onSelectDate,
  users,
  currentUser,
  onSwitchUser,
  notifications,
  onMarkAllRead,
  onNotificationNavigate,
  onResetDemoData,
  onOpenMobileMenu,
  onOpenMobileField,
  dataSource,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const vendorFactories = factories.filter((f) => f.vendorId === selectedVendorId);
  const vendorModels = models.filter((m) => m.vendorId === selectedVendorId);
  const filteredLines = lines.filter(
    (l) =>
      l.vendorId === selectedVendorId &&
      (!selectedFactoryId || l.factoryId === selectedFactoryId)
  );
  const linesToDisplay =
    filteredLines.length > 0
      ? filteredLines
      : lines.filter((l) => l.vendorId === selectedVendorId);

  const meta = TAB_TITLES[activeTab] || TAB_TITLES.lob;
  const showLineContextBar =
    activeTab === 'simulation' ||
    activeTab === 'config' ||
    activeTab === 'timestudy' ||
    activeTab === 'optimization' ||
    activeTab === 'declaration' ||
    activeTab === 'ai-camera';

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      {/* Row 1: Page Title + Date + Quick Vendor/Factory + Notifications + Profile */}
      <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 -ml-1.5 rounded-md text-slate-600 hover:bg-slate-100"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0 leading-tight">
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 truncate">
              {meta.title}
            </h1>
            <p className="hidden sm:block text-[11px] text-slate-500 truncate">
              {meta.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileField}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#0F766E] hover:bg-[#0D9488] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            title="Mở chế độ đo bấm giờ & quay video hiện trường"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Đo Mobile</span>
          </button>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => onSelectDate(e.target.value)}
            aria-label="Select date"
            className="hidden md:block text-xs font-mono tabular-nums font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
          />

          <span
            className="hidden xl:inline text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded whitespace-nowrap"
            title="Operating on local demo dataset persisted in browser storage"
          >
            {dataSource === 'Demo' ? 'Demo Data (70 Lines)' : 'Production Data'}
          </span>

          <button
            type="button"
            onClick={onResetDemoData}
            title="Reset all demo data"
            className="hidden sm:flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
              className="relative w-9 h-9 flex items-center justify-center rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden z-50">
                <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Cảnh báo & Phê duyệt
                  </span>
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[11px] font-medium text-[#0F766E] hover:underline"
                  >
                    Đã đọc tất cả
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {notifications.map((n) => (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => {
                        if (n.targetModule) onNotificationNavigate(n.targetModule);
                        setNotifOpen(false);
                      }}
                      className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition-colors flex items-start gap-2.5 ${
                        n.read ? 'opacity-70' : 'bg-slate-50/40'
                      }`}
                    >
                      {n.severity === 'critical' ? (
                        <AlertTriangle className="w-4 h-4 text-[#B91C1C] mt-0.5 shrink-0" />
                      ) : n.severity === 'warning' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                      ) : (
                        <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{n.detail}</p>
                        <p className="text-[10px] text-slate-400 mt-1">{n.timestamp}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Profile & Role Switcher */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((v) => !v)}
              className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-md border border-slate-200 hover:bg-slate-50 transition-colors"
            >
              <span className="w-6 h-6 rounded bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {currentUser.initials}
              </span>
              <span className="hidden md:flex flex-col items-start leading-tight text-left">
                <span className="text-xs font-semibold text-slate-900 whitespace-nowrap max-w-[115px] truncate">
                  {currentUser.name}
                </span>
                <span className="text-[10px] text-slate-500 whitespace-nowrap">
                  {currentUser.role}
                </span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg border border-slate-200 shadow-lg overflow-hidden z-50">
                <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50">
                  <p className="text-xs font-semibold text-slate-900">Chuyển vai trò (Demo)</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Phân quyền kiểm soát chỉnh sửa & phê duyệt.
                  </p>
                </div>
                <div className="py-1 max-h-72 overflow-y-auto">
                  {users.map((u) => {
                    const active = u.id === currentUser.id;
                    return (
                      <button
                        type="button"
                        key={u.id}
                        onClick={() => {
                          onSwitchUser(u.id);
                          setProfileOpen(false);
                        }}
                        className={`w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-slate-50 transition-colors ${
                          active ? 'bg-teal-50/60' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">{u.name}</p>
                          <p className="text-[11px] text-slate-500">{u.role}</p>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#0F766E] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Contextual Line Selector Strip when inspecting a specific line */}
      {showLineContextBar && (
        <div className="border-t border-slate-100 bg-[#FAFBFC] px-4 sm:px-6 py-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <ContextSelect
            label="Vendor"
            value={selectedVendorId}
            onChange={onSelectVendor}
            options={vendors.map((v) => ({ value: v.id, label: v.code }))}
          />
          <span className="text-slate-300 hidden sm:inline">›</span>
          <ContextSelect
            label="Factory"
            value={selectedFactoryId}
            onChange={onSelectFactory}
            options={vendorFactories.map((f) => ({
              value: f.id,
              label: `${f.code} · ${f.location.split(',')[0]}`,
            }))}
          />
          <span className="text-slate-300 hidden sm:inline">›</span>
          <ContextSelect
            label="Model"
            value={selectedModelId}
            onChange={onSelectModel}
            options={vendorModels.map((m) => ({ value: m.id, label: m.code }))}
          />
          <span className="text-slate-300 hidden sm:inline">›</span>
          <ContextSelect
            label="Line"
            value={selectedLineId}
            onChange={onSelectLine}
            options={linesToDisplay.map((l) => ({ value: l.id, label: l.code }))}
          />
        </div>
      )}
    </header>
  );
};

const ContextSelect: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}> = ({ label, value, onChange, options }) => (
  <div className="flex items-center gap-1.5">
    <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
      {label}
    </span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded px-2.5 py-1 pr-6 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 max-w-[175px] truncate"
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  </div>
);

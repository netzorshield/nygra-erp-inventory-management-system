import React from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  FileText,
  Search,
  SquarePen,
  User,
  LogOut,
  Globe,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Camera,
  Upload,
  Trash2
} from 'lucide-react';
import { UserAvatar, readProfileImageFile } from './UserAvatar.jsx';

export function MiniCalendar({ selectedDate, onSelectDate }) {
  // November 2026 starts on Sunday (Nov 1, 2026 is Sunday)
  const days = Array.from({ length: 30 }, (_, i) => i + 1);
  const nextMonthDays = [1, 2, 3, 4, 5];
  const selectedDayNum = Number((selectedDate || '2026-11-14').split('-')[2] || 14);

  return (
    <div className="select-none">
      <div className="flex items-center justify-between mb-4 px-2">
        <button type="button" className="text-slate-400 hover:text-slate-700 p-1">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-bold text-slate-800">November 2026</span>
        <button type="button" className="text-slate-400 hover:text-slate-700 p-1">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-slate-400 font-medium mb-2">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <div key={d}>{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {days.map((d) => {
          const isSelected = d === selectedDayNum;
          const dateStr = `2026-11-${String(d).padStart(2, '0')}`;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelectDate && onSelectDate(dateStr)}
              className={`h-8 w-8 mx-auto rounded-xl font-semibold flex items-center justify-center transition-all ${
                isSelected
                  ? 'bg-[#0F3460] text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {d}
            </button>
          );
        })}
        {nextMonthDays.map((d) => (
          <div
            key={`next-${d}`}
            className="h-8 w-8 mx-auto flex items-center justify-center text-slate-300"
          >
            {d}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ScheduleView({ schedules }) {
  const [selectedDate, setSelectedDate] = React.useState('2026-11-14');
  const dayEvents = schedules.filter((s) => s.event_date === selectedDate);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Schedule</h2>
          <p className="text-xs text-slate-500">
            Manage NYGRA batch runs, stock audits, QC inspections, and Malabar branch dispatch convoys.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" /> Download PDF
          </button>
          <button className="w-9 h-9 rounded-full bg-[#0F3460] hover:bg-blue-950 text-white flex items-center justify-center shadow-xs">
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs">
          <h3 className="text-xs font-bold text-slate-900 mb-4">Calendar</h3>
          <MiniCalendar selectedDate={selectedDate} onSelectDate={setSelectedDate} />
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Events for {selectedDate === '2026-11-14' ? 'November 14th, 2026' : selectedDate}
            </h3>
            <p className="text-xs text-slate-400">
              You have {dayEvents.length} ERP events scheduled.
            </p>
          </div>

          {dayEvents.length === 0 ? (
            <div className="bg-slate-50/70 rounded-2xl border border-slate-200/80 p-10 text-center text-xs text-slate-400">
              No events for this day. Select November 14, 16, or 20 to view scheduled ERP activities.
            </div>
          ) : (
            <div className="space-y-3">
              {dayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-0.5 rounded-lg">
                        {ev.event_time}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {ev.category}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1">{ev.title}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Unit: <strong>{ev.unit_name}</strong> • Lead: {ev.coordinator}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
                    {ev.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProgramsView({ programs, onOpenNewProgram }) {
  const [catTab, setCatTab] = React.useState('ALL');
  const filtered =
    catTab === 'ALL' ? programs : programs.filter((p) => p.category === catTab);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Programs & ERP SOPs</h2>
          <p className="text-xs text-slate-500">
            Manage NYGRA organization control programs, QC gates, stock audits, and report formats.
          </p>
        </div>
        <button
          onClick={onOpenNewProgram}
          className="px-4 py-2.5 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" /> New Program
        </button>
      </div>

      {/* Segmented Pills matching Screenshot */}
      <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
        {[
          { id: 'ALL', label: 'All ERP Programs' },
          { id: 'General Program', label: 'General Programs' },
          { id: 'Special Program', label: 'Special Programs' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setCatTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              catTab === t.id
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Cards Grid matching Programs screenshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs flex flex-col justify-between space-y-4 hover:shadow-sm transition-shadow"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">{p.title}</h3>
                <button className="text-slate-400 hover:text-slate-700">
                  <SquarePen className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                {p.description}
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <CalendarIcon className="w-3.5 h-3.5 text-slate-400" />
                <span>Schedule: {p.schedule_freq}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>Report: {p.report_freq}</span>
              </div>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="inline-block px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-800 text-[11px] font-semibold">
                  {p.data_fields_count} Data Fields
                </span>
                <span className="text-[11px] text-slate-400 font-medium">
                  {p.assigned_role}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ReportsView({ reports, programs, currentUser, onSubmitReport }) {
  const [subTab, setSubTab] = React.useState('Reports Inbox');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [filterType, setFilterType] = React.useState('All Reports');

  const [form, setForm] = React.useState({
    program_title: 'Main Godown Cycle Count & Stock Audit',
    unit_name: 'Main Godown Central Hub',
    report_date: '2026-11-14',
    attendance_count: 8,
    summary_notes: '',
    discrepancy_flag: false
  });

  const filteredReports = reports.filter((r) => {
    const matchesSearch =
      r.program_title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.submitted_by.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.summary_notes.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType =
      filterType === 'All Reports' || r.program_title === filterType;
    return matchesSearch && matchesType;
  });

  const handleReportSubmit = (e) => {
    e.preventDefault();
    if (!form.summary_notes) return;
    onSubmitReport({
      ...form,
      submitted_by: currentUser.full_name,
      role_title: currentUser.role_title
    });
    setForm({ ...form, summary_notes: '' });
    setSubTab('Reports Inbox');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Manage incoming reports and generate summaries.
        </h2>
      </div>

      {/* Sub-tabs matching Reports screenshot */}
      <div className="inline-flex bg-slate-100 p-1 rounded-xl gap-1">
        {['Reports Inbox', 'Generate / Submit Report'].map((t) => (
          <button
            key={t}
            onClick={() => setSubTab(t)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              subTab === t
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {subTab === 'Reports Inbox' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5" />
              <input
                type="text"
                placeholder="Search reports by auditor, QC inspector, branch, or batch..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-xs focus:border-blue-800 focus:outline-none"
              />
            </div>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700"
            >
              <option value="All Reports">All Reports</option>
              {programs.map((p) => (
                <option key={p.id} value={p.title}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-2xs">
            {filteredReports.map((r) => (
              <div key={r.id} className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-900 bg-blue-50 px-2.5 py-0.5 rounded-md">
                      {r.report_no}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{r.program_title}</span>
                    {r.discrepancy_flag === 1 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-bold">
                        Quarantine / Exception Logged
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{r.summary_notes}</p>
                  <p className="text-[11px] text-slate-400">
                    Submitted by: <strong>{r.submitted_by}</strong> ({r.role_title}) • Unit: {r.unit_name} • Date: {r.report_date}
                  </p>
                </div>
                <div className="shrink-0">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {r.approved_by_head}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleReportSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-4 max-w-2xl"
        >
          <h3 className="text-sm font-bold text-slate-900">
            Submit Official Audit / QC / Branch Verification Report
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Program / Control Type</label>
              <select
                value={form.program_title}
                onChange={(e) => setForm({ ...form, program_title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                {programs.map((p) => (
                  <option key={p.id} value={p.title}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Godown / Branch / Dept</label>
              <input
                type="text"
                value={form.unit_name}
                onChange={(e) => setForm({ ...form, unit_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Report Date</label>
              <input
                type="date"
                value={form.report_date}
                onChange={(e) => setForm({ ...form, report_date: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Staff Attendance on Shift</label>
              <input
                type="number"
                value={form.attendance_count}
                onChange={(e) => setForm({ ...form, attendance_count: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Detailed Verification Findings (Sent directly to Functional Head / CFO / Quality Head)
            </label>
            <textarea
              rows="3"
              required
              placeholder="Enter physical stock count, batch yield, or branch damage findings..."
              value={form.summary_notes}
              onChange={(e) => setForm({ ...form, summary_notes: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#0F3460] hover:bg-blue-950 text-white text-xs font-semibold"
          >
            Submit Report
          </button>
        </form>
      )}
    </div>
  );
}

export function ProfileView({ currentUser, onSignOut, onUpdateUser }) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [form, setForm] = React.useState({
    full_name: currentUser.full_name || '',
    username: currentUser.username || '',
    phone: currentUser.phone || '',
    place: currentUser.place || '',
    profile_photo: currentUser.profile_photo || '',
    current_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [showCurPwd, setShowCurPwd] = React.useState(false);
  const [showNewPwd, setShowNewPwd] = React.useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [uploadingQuickPhoto, setUploadingQuickPhoto] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState('');
  const [successMsg, setSuccessMsg] = React.useState('');
  const quickPhotoInputRef = React.useRef(null);
  const formPhotoInputRef = React.useRef(null);

  React.useEffect(() => {
    setForm({
      full_name: currentUser.full_name || '',
      username: currentUser.username || '',
      phone: currentUser.phone || '',
      place: currentUser.place || '',
      profile_photo: currentUser.profile_photo || '',
      current_password: '',
      new_password: '',
      confirm_password: ''
    });
    setErrorMsg('');
  }, [
    currentUser.id,
    currentUser.full_name,
    currentUser.username,
    currentUser.phone,
    currentUser.place,
    currentUser.profile_photo
  ]);

  // Direct one-click profile photo upload from the Profile header avatar (saves & propagates immediately)
  const handleQuickPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateUser) return;
    setErrorMsg('');
    setSuccessMsg('');
    setUploadingQuickPhoto(true);
    try {
      const dataUrl = await readProfileImageFile(file);
      const res = await onUpdateUser(currentUser.id, {
        profile_photo: dataUrl
      });
      if (res && res.error) {
        setErrorMsg(res.error);
        return;
      }
      setForm((prev) => ({ ...prev, profile_photo: dataUrl }));
      setSuccessMsg('Profile picture updated across all views.');
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to upload profile photo.');
    } finally {
      setUploadingQuickPhoto(false);
    }
  };

  // Profile photo selection inside Edit Profile form
  const handleFormPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const dataUrl = await readProfileImageFile(file);
      setForm((prev) => ({ ...prev, profile_photo: dataUrl }));
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to read selected image.');
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const wantsPwdChange = Boolean(form.new_password || form.confirm_password || form.current_password);
    if (wantsPwdChange) {
      if (!form.current_password) {
        setErrorMsg('Please enter your current password to set a new password.');
        return;
      }
      if (form.new_password.length < 6) {
        setErrorMsg('New password must be at least 6 characters long.');
        return;
      }
      if (form.new_password !== form.confirm_password) {
        setErrorMsg('New password and confirm password do not match.');
        return;
      }
    }

    if (!onUpdateUser) return;
    setSaving(true);
    try {
      const res = await onUpdateUser(currentUser.id, {
        full_name: form.full_name,
        username: form.username,
        phone: form.phone,
        place: form.place,
        profile_photo: form.profile_photo,
        require_current_password: wantsPwdChange,
        current_password: wantsPwdChange ? form.current_password : '',
        new_password: wantsPwdChange ? form.new_password : ''
      });
      if (res && res.error) {
        setErrorMsg(res.error);
        return;
      }
      setForm((p) => ({ ...p, current_password: '', new_password: '', confirm_password: '' }));
      setIsEditing(false);
      setSuccessMsg(
        wantsPwdChange
          ? 'Profile details and password updated successfully.'
          : 'Profile details updated successfully.'
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6 py-4">
      {/* Header Avatar — Displays live currentUser.profile_photo with instant camera upload */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="relative group shrink-0">
            <input
              ref={quickPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleQuickPhotoUpload}
              className="hidden"
            />
            <UserAvatar
              src={currentUser.profile_photo}
              name={currentUser.full_name}
              sizeClass="w-16 h-16"
              textClass="text-2xl"
              fallbackClassName="bg-blue-100 text-blue-950 border border-blue-200/80"
              borderClass="border-2 border-white shadow-sm ring-1 ring-slate-200"
            />
            {onUpdateUser && (
              <button
                type="button"
                disabled={uploadingQuickPhoto}
                onClick={() => quickPhotoInputRef.current?.click()}
                title="Change profile picture"
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0F3460] hover:bg-[#0B2545] text-white border-2 border-white shadow-xs flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">{currentUser.full_name}</h2>
            <p className="text-xs font-semibold text-blue-700">{currentUser.role_title}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {currentUser.username ? `@${currentUser.username} · ` : ''}+91{currentUser.phone} · Reports to: {currentUser.reports_to_role}
            </p>
          </div>
        </div>
        {onUpdateUser && (
          <button
            type="button"
            onClick={() => {
              setIsEditing((v) => !v);
              setErrorMsg('');
              setSuccessMsg('');
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shadow-2xs cursor-pointer shrink-0"
          >
            <SquarePen className="w-3.5 h-3.5 text-[#0F3460]" />
            <span>{isEditing ? 'Cancel Edit' : 'Edit Profile'}</span>
          </button>
        )}
      </div>

      {!isEditing && errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* EDIT PROFILE & CHANGE PASSWORD CARD */}
      {isEditing && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 border-b border-slate-100 pb-3">
            <KeyRound className="w-4 h-4 text-[#0F3460]" />
            <span>Edit Profile &amp; Change Password</span>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Profile Photo Uploader inside Edit Profile */}
          <div className="flex items-center gap-4 p-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70">
            <input
              ref={formPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleFormPhotoUpload}
              className="hidden"
            />
            <div
              onClick={() => formPhotoInputRef.current?.click()}
              className="relative cursor-pointer group shrink-0"
              title="Click to select a new profile photo"
            >
              <UserAvatar
                src={form.profile_photo}
                name={form.full_name}
                sizeClass="w-14 h-14"
                textClass="text-sm"
                fallbackClassName="bg-blue-50 text-blue-900 border border-blue-200"
              />
              <div className="absolute inset-0 rounded-full bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera className="w-4 h-4" />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => formPhotoInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#0F3460]" />
                  <span>{form.profile_photo ? 'Change Photo' : 'Upload Photo'}</span>
                </button>
                {form.profile_photo && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, profile_photo: '' }))}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                JPG, PNG or WEBP. Updates immediately across the top bar and directory on save.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium focus:border-[#0F3460] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, '') })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono font-semibold focus:border-[#0F3460] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium focus:border-[#0F3460] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Place / City</label>
              <input
                type="text"
                value={form.place}
                onChange={(e) => setForm({ ...form, place: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium focus:border-[#0F3460] focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#0F3460]" /> Change Password
              </span>
              <span className="text-[11px] text-slate-400">Optional — leave blank to keep current</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type={showCurPwd ? 'text' : 'password'}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="Enter current password"
                  autoComplete="current-password"
                  value={form.current_password}
                  onChange={(e) => setForm({ ...form, current_password: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 pl-9 pr-9 py-2 text-xs focus:border-[#0F3460] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurPwd((v) => !v)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showCurPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type={showNewPwd ? 'text' : 'password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Min 6 characters"
                    autoComplete="new-password"
                    value={form.new_password}
                    onChange={(e) => setForm({ ...form, new_password: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 pl-9 pr-9 py-2 text-xs focus:border-[#0F3460] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPwd((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showNewPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type={showConfirmPwd ? 'text' : 'password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    value={form.confirm_password}
                    onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 pl-9 pr-9 py-2 text-xs focus:border-[#0F3460] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPwd((v) => !v)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showConfirmPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#0F3460] hover:bg-[#0B2545] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Personal & Bank Card matching Profile screenshot */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <User className="w-4 h-4 text-slate-500" />
          <span>Personal Details</span>
        </div>

        <div className="grid grid-cols-2 gap-y-3 text-xs pt-2">
          <div className="text-slate-500">Username</div>
          <div className="font-mono font-semibold text-slate-900">@{currentUser.username || 'user'}</div>
          <div className="text-slate-500">Date of Birth</div>
          <div className="font-semibold text-slate-900">{currentUser.dob || '—'}</div>
          <div className="text-slate-500">Marital Status</div>
          <div className="font-semibold text-slate-900">{currentUser.marital_status}</div>
          <div className="text-slate-500">Assigned Unit</div>
          <div className="font-semibold text-slate-900">{currentUser.unit_name}</div>
          <div className="text-slate-500">Control Authority</div>
          <div className="font-semibold text-emerald-700">{currentUser.independence_badge}</div>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <span className="inline-block text-[11px] font-bold text-blue-800 bg-blue-50 px-2 py-0.5 rounded mb-3">
            Bank Details
          </span>
          <div className="bg-slate-50 rounded-xl p-4 grid grid-cols-2 gap-y-2.5 text-xs">
            <div className="text-slate-500">Account Name:</div>
            <div className="font-medium text-slate-800">{currentUser.bank_account_name || '-'}</div>
            <div className="text-slate-500">Account No:</div>
            <div className="font-medium text-slate-800">{currentUser.bank_account_no || '-'}</div>
            <div className="text-slate-500">IFSC:</div>
            <div className="font-medium text-slate-800">{currentUser.bank_ifsc || '-'}</div>
            <div className="text-slate-500">Bank:</div>
            <div className="font-medium text-slate-800">{currentUser.bank_name || '-'}</div>
          </div>
        </div>
      </div>

      {/* Settings Card matching Profile screenshot */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-500">Settings</span>
        <div className="bg-white rounded-2xl border border-slate-200 px-5 py-4 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2.5 text-xs font-bold text-slate-800">
            <Globe className="w-4 h-4 text-slate-500" />
            <span>App Language</span>
          </div>
          <select className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium">
            <option value="English">English</option>
            <option value="Malayalam">Malayalam</option>
          </select>
        </div>
      </div>

      {/* Red Log Out Button matching Profile screenshot */}
      <button
        onClick={onSignOut}
        className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
      >
        <LogOut className="w-4 h-4" /> Log Out
      </button>
    </div>
  );
}

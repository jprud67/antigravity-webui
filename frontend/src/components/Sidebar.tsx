import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { 
  Plus, 
  MessageSquare, 
  FolderGit2, 
  Settings as SettingsIcon, 
  FileText, 
  ChevronRight,
  Clock,
  Search,
  HardDrive,
  Activity,
  LogOut,
  Pin,
  PinOff,
  MoreVertical,
  GitBranch,
  X,
  Palette,
  HelpCircle,
  CheckSquare,
  Square,
  Trash2,
  Tag,
  Folder,
  Download, 
  Check, 
  Loader2,
  Upload,
  Archive,
  SlidersHorizontal,
  ArrowUpDown,
  BarChart3,
  RotateCcw,
  FileArchive,
  BookmarkPlus,
  Star,
  Package,
  Radio,
  Layers,
  Brain,
  Container,
  Database,
  ChevronDown,
  Network,
  History,
  Boxes,
  RotateCw
} from 'lucide-react';
import type { Conversation } from '../types';
import { AntigravityIcon } from './AntigravityLogo';
import { useI18n, SUPPORTED_LANGUAGES } from '../services/i18n';
import type { GoogleAccountInfo } from '../services/api';
import { bulkConversationAction, bulkConversationExport, exportConversationsZip, importConversation } from '../services/api';
import { showToast } from '../services/toast';
import { showConfirm } from '../services/dialog';
import { QuickThemePopover } from './QuickThemePopover';

function parseSafeDate(dateVal: any): Date {
  if (!dateVal) return new Date(0);
  try {
    if (typeof dateVal === 'number') {
      const d = new Date(dateVal < 10000000000 ? dateVal * 1000 : dateVal);
      return isNaN(d.getTime()) ? new Date(0) : d;
    }
    if (typeof dateVal === 'string') {
      const s = dateVal.trim();
      if (!s) return new Date(0);
      if (/^\d+(\.\d+)?$/.test(s)) {
        const n = parseFloat(s);
        const d = new Date(n < 10000000000 ? n * 1000 : n);
        return isNaN(d.getTime()) ? new Date(0) : d;
      }
      const d = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
      return isNaN(d.getTime()) ? new Date(0) : d;
    }
    const d = new Date(dateVal);
    return isNaN(d.getTime()) ? new Date(0) : d;
  } catch {
    return new Date(0);
  }
}

export interface SavedFilterView {
  id: string;
  name: string;
  tags: string[];
  dateFilter: 'all' | 'today' | '7d' | '30d';
  project: string | null;
  sortOrder: 'recent' | 'oldest' | 'alpha_asc' | 'alpha_desc';
  search?: string;
  createdAt: number;
}

const SAVED_VIEWS_STORAGE_KEY = 'antigravity_saved_views';

function loadStoredSavedViews(): SavedFilterView[] {
  try {
    const raw = localStorage.getItem(SAVED_VIEWS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function persistSavedViews(views: SavedFilterView[]) {
  try {
    localStorage.setItem(SAVED_VIEWS_STORAGE_KEY, JSON.stringify(views));
  } catch {}
}

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  onOpenSettings: () => void;
  onOpenWorkspaces: () => void;
  onOpenArtifacts: () => void;
  onOpenFiles?: () => void;
  onOpenTasks?: () => void;
  onOpenLanguages?: () => void;
  onOpenHelp?: () => void;
  onLogout?: () => void;
  onTogglePin?: (id: string, currentPin: boolean) => void;
  onEditSessionMeta?: (conv: Conversation) => void;
  currentWorkspace: string;
  activeModel?: string;
  activeEffort?: string;
  onSearchQuery?: (q: string) => void;
  activeGoogleAccount?: GoogleAccountInfo | null;
  onOpenGoogleAccount?: () => void;
  onRefreshConversations?: () => Promise<void> | void;
  updateAvailable?: boolean;
  onOpenUpdates?: () => void;
  onOpenAnalytics?: () => void;
  onOpenFtsSearch?: () => void;
  onOpenMcpCatalog?: () => void;
  onOpenDoctor?: () => void;
  onOpenRemoteAccess?: () => void;
  onOpenGateway?: () => void;
  onOpenWorktreeDashboard?: () => void;
  onOpenCanvasStudio?: () => void;
  onOpenVectorMemory?: () => void;
  onOpenDockerStudio?: () => void;
  onOpenDatabaseStudio?: () => void;
  onOpenOrchestrator?: () => void;
  onOpenCheckpointStudio?: () => void;
  onOpenCoordinator?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = React.memo(({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  isMobileOpen = false,
  onCloseMobile,
  onOpenSettings,
  onOpenWorkspaces,
  onOpenArtifacts,
  onOpenFiles,
  onOpenTasks,
  onOpenLanguages,
  onOpenHelp,
  onLogout,
  onTogglePin,
  onEditSessionMeta,
  currentWorkspace,
  activeModel = 'Gemini 4 Hydrogen',
  activeEffort,
  onSearchQuery,
  activeGoogleAccount,
  onOpenGoogleAccount,
  onRefreshConversations,
  updateAvailable,
  onOpenUpdates,
  onOpenAnalytics,
  onOpenFtsSearch,
  onOpenMcpCatalog,
  onOpenDoctor,
  onOpenRemoteAccess,
  onOpenGateway,
  onOpenWorktreeDashboard,
  onOpenCanvasStudio,
  onOpenVectorMemory,
  onOpenDockerStudio,
  onOpenDatabaseStudio,
  onOpenOrchestrator,
  onOpenCheckpointStudio,
  onOpenCoordinator,
}) => {
  const { lang, t } = useI18n();
  const currentLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === lang) || SUPPORTED_LANGUAGES[0];
  const [searchFilter, setSearchFilter] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Theme quick popover
  const [isThemePopoverOpen, setIsThemePopoverOpen] = useState(false);

  // Advanced filters & sorting states
  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [projectFilter, setProjectFilter] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'recent' | 'oldest' | 'alpha_asc' | 'alpha_desc'>('recent');

  // Saved Filter Views
  const [savedViews, setSavedViews] = useState<SavedFilterView[]>(loadStoredSavedViews);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [showSaveViewModal, setShowSaveViewModal] = useState(false);
  const [newViewName, setNewViewName] = useState('');

  // Bulk mode states
  const [isBulkMode, setIsBulkMode] = useState(false);
  const [selectedConvIds, setSelectedConvIds] = useState<Set<string>>(new Set());

  // Collapsible Studios & Tools Drawer in footer (defaults to collapsed for maximum discussion space)
  const [isToolsExpanded, setIsToolsExpanded] = useState<boolean>(() => {
    try {
      return localStorage.getItem('antigravity_sidebar_tools_expanded') === 'true';
    } catch {
      return false;
    }
  });

  const toggleToolsExpanded = useCallback(() => {
    setIsToolsExpanded((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('antigravity_sidebar_tools_expanded', String(next));
      } catch {}
      return next;
    });
  }, []);
  const [isBulkLoading, setIsBulkLoading] = useState(false);
  const [showBulkTagModal, setShowBulkTagModal] = useState(false);
  const [bulkTagMode, setBulkTagMode] = useState<'add' | 'replace'>('add');
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [showBulkProjectModal, setShowBulkProjectModal] = useState(false);
  const [bulkProjectInput, setBulkProjectInput] = useState('');
  const [bulkProjectColor, setBulkProjectColor] = useState('#3B82F6');
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await importConversation(payload);
      showToast(t('toast_session_imported', 'Session imported: {0}').replace('{0}', res.title), 'success');
      if (onRefreshConversations) {
        await onRefreshConversations();
      }
      if (res.conversation_id) {
        onSelectConversation(res.conversation_id);
      }
    } catch (err: any) {
      showToast(t('err_session_import', 'Error importing session: {0}').replace('{0}', err.message), 'error');
    } finally {
      e.target.value = '';
    }
  };

  // Extract all unique tags
  const allTags = useMemo(() => {
    const tagsSet = new Set<string>();
    conversations.forEach((c) => {
      (c.tags || []).forEach((t) => tagsSet.add(t));
    });
    return Array.from(tagsSet);
  }, [conversations]);

  // Extract all unique projects
  const allProjects = useMemo(() => {
    const map = new Map<string, string>();
    conversations.forEach((c) => {
      if (c.project && c.project.trim()) {
        map.set(c.project.trim(), c.projectColor || '#3B82F6');
      }
    });
    return Array.from(map.entries()).map(([name, color]) => ({ name, color }));
  }, [conversations]);

  // Active filter count
  const activeFilterCount = useMemo(() => {
    return (selectedTags.length > 0 ? 1 : 0) +
      (dateFilter !== 'all' ? 1 : 0) +
      (projectFilter !== null ? 1 : 0) +
      (sortOrder !== 'recent' ? 1 : 0);
  }, [selectedTags, dateFilter, projectFilter, sortOrder]);

  const handleResetFilters = useCallback(() => {
    setSelectedTags([]);
    setDateFilter('all');
    setProjectFilter(null);
    setSortOrder('recent');
    setSearchFilter('');
    setActiveViewId(null);
  }, []);

  const handleApplySavedView = (view: SavedFilterView) => {
    if (activeViewId === view.id) {
      setActiveViewId(null);
      handleResetFilters();
    } else {
      setActiveViewId(view.id);
      setSelectedTags(view.tags || []);
      setDateFilter(view.dateFilter || 'all');
      setProjectFilter(view.project || null);
      setSortOrder(view.sortOrder || 'recent');
      if (view.search) {
        setSearchFilter(view.search);
        onSearchQuery?.(view.search);
      }
    }
  };

  const handleSaveCurrentView = () => {
    if (!newViewName.trim()) return;
    const newView: SavedFilterView = {
      id: 'view_' + Date.now(),
      name: newViewName.trim(),
      tags: selectedTags,
      dateFilter,
      project: projectFilter,
      sortOrder,
      search: searchFilter || undefined,
      createdAt: Date.now(),
    };
    const updated = [...savedViews, newView];
    setSavedViews(updated);
    persistSavedViews(updated);
    setActiveViewId(newView.id);
    setNewViewName('');
    setShowSaveViewModal(false);
    showToast(t('toast_view_saved', 'Vue de filtre enregistrée : {0}').replace('{0}', newView.name), 'success');
  };

  const handleDeleteSavedView = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = savedViews.filter((v) => v.id !== id);
    setSavedViews(updated);
    persistSavedViews(updated);
    if (activeViewId === id) setActiveViewId(null);
    showToast(t('toast_view_deleted', 'Vue supprimée'), 'info');
  };

  const handleToggleTag = useCallback((tag: string) => {
    const lower = tag.toLowerCase();
    setSelectedTags((prev) =>
      prev.includes(lower) ? prev.filter((t) => t !== lower) : [...prev, lower]
    );
  }, []);

  const handleSearchChange = (val: string) => {
    setSearchFilter(val);
    if (onSearchQuery) {
      // Debounce the backend search (deep transcript scan) to avoid a request per keystroke
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = setTimeout(() => {
        onSearchQuery(val);
      }, 350);
    }
  };

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, []);

  // Filter & sort conversations
  const filtered = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOf7Days = new Date(startOfToday);
    startOf7Days.setDate(startOf7Days.getDate() - 7);
    const startOf30Days = new Date(startOfToday);
    startOf30Days.setDate(startOf30Days.getDate() - 30);

    const result = conversations.filter((c) => {
      // Multi-tag matching: must contain all selected tags
      if (selectedTags.length > 0) {
        const cTags = (c.tags || []).map((t) => (typeof t === 'string' ? t.toLowerCase() : ''));
        const matchesAll = selectedTags.every((st) => cTags.includes(st));
        if (!matchesAll) return false;
      }

      // Project filter
      if (projectFilter !== null) {
        if ((c.project || '').trim().toLowerCase() !== projectFilter.toLowerCase()) {
          return false;
        }
      }

      // Date range filter
      if (dateFilter !== 'all') {
        const d = parseSafeDate(c.last_modified_time);
        if (dateFilter === 'today' && d < startOfToday) return false;
        if (dateFilter === '7d' && d < startOf7Days) return false;
        if (dateFilter === '30d' && d < startOf30Days) return false;
      }

      // Search query
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase();
        const titleMatch = (c.customTitle || c.title || '').toLowerCase().includes(q);
        const previewMatch = (c.preview || '').toLowerCase().includes(q);
        const projectMatch = (c.project || '').toLowerCase().includes(q);
        const tagsMatch = (c.tags || []).some((t) => typeof t === 'string' && t.toLowerCase().includes(q));
        const snippetMatch = (c.match_snippet || '').toLowerCase().includes(q);
        if (!titleMatch && !previewMatch && !projectMatch && !tagsMatch && !snippetMatch) {
          return false;
        }
      }

      return true;
    });

    // Sort order
    return result.sort((a, b) => {
      if (sortOrder === 'recent') {
        const dateA = parseSafeDate(a.last_modified_time).getTime();
        const dateB = parseSafeDate(b.last_modified_time).getTime();
        return dateB - dateA;
      }
      if (sortOrder === 'oldest') {
        const dateA = parseSafeDate(a.last_modified_time).getTime();
        const dateB = parseSafeDate(b.last_modified_time).getTime();
        return dateA - dateB;
      }
      if (sortOrder === 'alpha_asc') {
        const titleA = (a.customTitle || a.title || '').toLowerCase();
        const titleB = (b.customTitle || b.title || '').toLowerCase();
        return titleA.localeCompare(titleB);
      }
      if (sortOrder === 'alpha_desc') {
        const titleA = (a.customTitle || a.title || '').toLowerCase();
        const titleB = (b.customTitle || b.title || '').toLowerCase();
        return titleB.localeCompare(titleA);
      }
      return 0;
    });
  }, [conversations, selectedTags, projectFilter, dateFilter, searchFilter, sortOrder]);

  // Grouping logic (chronological or alphabetical)
  const groupedConversations = useMemo(() => {
    const pinned: Conversation[] = [];
    const archived: Conversation[] = [];
    const regular: Conversation[] = [];

    filtered.forEach((c) => {
      if (c.archived) {
        archived.push(c);
      } else if (c.pinned) {
        pinned.push(c);
      } else {
        regular.push(c);
      }
    });

    // If alphabetical sort is active, preserve clean alphabetical order in one dedicated section
    if (sortOrder === 'alpha_asc' || sortOrder === 'alpha_desc') {
      const alphaLabel = sortOrder === 'alpha_asc' ? `🔤 ${t('alphabetical_asc', 'Alphabetical (A → Z)')}` : `🔤 ${t('alphabetical_desc', 'Alphabetical (Z → A)')}`;
      return [
        { label: `📌 ${t('pinned_section', 'Pinned')}`, items: pinned },
        { label: alphaLabel, items: regular },
        { label: `📦 ${t('archives', 'Archives')}`, items: archived },
      ].filter((g) => g.items.length > 0);
    }

    const today: Conversation[] = [];
    const yesterday: Conversation[] = [];
    const last7Days: Conversation[] = [];
    const last30Days: Conversation[] = [];
    const older: Conversation[] = [];

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    const startOf7Days = new Date(startOfToday);
    startOf7Days.setDate(startOf7Days.getDate() - 7);
    const startOf30Days = new Date(startOfToday);
    startOf30Days.setDate(startOf30Days.getDate() - 30);

    regular.forEach((c) => {
      const date = parseSafeDate(c.last_modified_time);
      if (date >= startOfToday) {
        today.push(c);
      } else if (date >= startOfYesterday) {
        yesterday.push(c);
      } else if (date >= startOf7Days) {
        last7Days.push(c);
      } else if (date >= startOf30Days) {
        last30Days.push(c);
      } else {
        older.push(c);
      }
    });

    return [
      { label: `📌 ${t('pinned_section', 'Pinned')}`, items: pinned },
      { label: `📅 ${t('today', 'Today')}`, items: today },
      { label: `📅 ${t('yesterday', 'Yesterday')}`, items: yesterday },
      { label: `📅 ${t('last_7_days', 'Last 7 days')}`, items: last7Days },
      { label: `📅 ${t('this_month', 'This month')}`, items: last30Days },
      { label: `🗄️ ${t('older', 'Older')}`, items: older },
      { label: `📦 ${t('archives', 'Archives')}`, items: archived },
    ].filter((g) => g.items.length > 0);
  }, [filtered, t, sortOrder]);

  // Bulk selection helpers & handlers
  const isAllSelected = useMemo(() => {
    if (filtered.length === 0) return false;
    return filtered.every((c) => selectedConvIds.has(c.conversation_id));
  }, [filtered, selectedConvIds]);

  const isAllSelectedArchived = useMemo(() => {
    if (selectedConvIds.size === 0) return false;
    return Array.from(selectedConvIds).every((id) => conversations.find((c) => c.conversation_id === id)?.archived);
  }, [selectedConvIds, conversations]);

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedConvIds(new Set());
    } else {
      setSelectedConvIds(new Set(filtered.map((c) => c.conversation_id)));
    }
  };

  const handleToggleCardSelection = (id: string) => {
    setSelectedConvIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleBulkDelete = useCallback(async () => {
    if (selectedConvIds.size === 0) return;
    const count = selectedConvIds.size;
    if (!(await showConfirm(t('confirm_bulk_delete', 'Permanently delete these {0} session(s)? This action cannot be undone.').replace('{0}', String(count)), { destructive: true }))) {
      return;
    }
    setIsBulkLoading(true);
    try {
      const ids = Array.from(selectedConvIds);
      await bulkConversationAction({
        action: 'delete',
        conversation_ids: ids,
      });
      if (activeConversationId && ids.includes(activeConversationId)) {
        onNewConversation();
      }
      setSelectedConvIds(new Set());
      setIsBulkMode(false);
      showToast(t('toast_bulk_deleted', '{0} session(s) deleted').replace('{0}', String(count)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_bulk_delete', 'Error during bulk deletion'), 'error');
    } finally {
      if (onRefreshConversations) {
        try {
          await onRefreshConversations();
        } catch {}
      }
      setIsBulkLoading(false);
    }
  }, [selectedConvIds, t, activeConversationId, onNewConversation, onRefreshConversations]);

  const handleBulkPin = async (pinState: boolean) => {
    if (selectedConvIds.size === 0) return;
    const count = selectedConvIds.size;
    setIsBulkLoading(true);
    try {
      const ids = Array.from(selectedConvIds);
      await bulkConversationAction({
        action: pinState ? 'pin' : 'unpin',
        conversation_ids: ids,
      });
      setSelectedConvIds(new Set());
      setIsBulkMode(false);
      showToast(pinState ? t('toast_bulk_pinned', '{0} session(s) pinned').replace('{0}', String(count)) : t('toast_bulk_unpinned', '{0} session(s) unpinned').replace('{0}', String(count)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_bulk_pin', 'Error during bulk pin/unpin'), 'error');
    } finally {
      if (onRefreshConversations) {
        try {
          await onRefreshConversations();
        } catch {}
      }
      setIsBulkLoading(false);
    }
  };

  const handleBulkArchive = async (archiveState: boolean) => {
    if (selectedConvIds.size === 0) return;
    const count = selectedConvIds.size;
    setIsBulkLoading(true);
    try {
      const ids = Array.from(selectedConvIds);
      await bulkConversationAction({
        action: archiveState ? 'archive' : 'unarchive',
        conversation_ids: ids,
      });
      setSelectedConvIds(new Set());
      setIsBulkMode(false);
      showToast(archiveState ? t('toast_bulk_archived', '{0} session(s) archived').replace('{0}', String(count)) : t('toast_bulk_unarchived', '{0} session(s) unarchived').replace('{0}', String(count)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_bulk_archive', 'Error during bulk archiving'), 'error');
    } finally {
      if (onRefreshConversations) {
        try {
          await onRefreshConversations();
        } catch {}
      }
      setIsBulkLoading(false);
    }
  };

  const handleApplyBulkTags = async () => {
    if (selectedConvIds.size === 0) return;
    const count = selectedConvIds.size;
    const tags = bulkTagInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    setIsBulkLoading(true);
    try {
      await bulkConversationAction({
        action: 'tag',
        conversation_ids: Array.from(selectedConvIds),
        payload: { tags, mode: bulkTagMode },
      });
      setShowBulkTagModal(false);
      setBulkTagInput('');
      setSelectedConvIds(new Set());
      setIsBulkMode(false);
      showToast(t('toast_bulk_tagged', 'Tags applied to {0} session(s)').replace('{0}', String(count)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_bulk_tag', 'Error applying tags'), 'error');
    } finally {
      if (onRefreshConversations) {
        try {
          await onRefreshConversations();
        } catch {}
      }
      setIsBulkLoading(false);
    }
  };

  const handleApplyBulkProject = async (clear = false) => {
    if (selectedConvIds.size === 0) return;
    const count = selectedConvIds.size;
    setIsBulkLoading(true);
    try {
      await bulkConversationAction({
        action: 'project',
        conversation_ids: Array.from(selectedConvIds),
        payload: {
          project: clear ? '' : bulkProjectInput.trim(),
          projectColor: clear ? '' : bulkProjectColor,
        },
      });
      setShowBulkProjectModal(false);
      setBulkProjectInput('');
      setSelectedConvIds(new Set());
      setIsBulkMode(false);
      showToast(clear ? t('toast_project_removed', 'Project removed from {0} session(s)').replace('{0}', String(count)) : t('toast_project_assigned', 'Project assigned to {0} session(s)').replace('{0}', String(count)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_bulk_project', 'Error assigning project'), 'error');
    } finally {
      if (onRefreshConversations) {
        try {
          await onRefreshConversations();
        } catch {}
      }
      setIsBulkLoading(false);
    }
  };

  const handleBulkExport = async () => {
    if (selectedConvIds.size === 0) return;
    const count = selectedConvIds.size;
    setIsBulkLoading(true);
    try {
      await bulkConversationExport(Array.from(selectedConvIds));
      setSelectedConvIds(new Set());
      setIsBulkMode(false);
      showToast(t('toast_bulk_exported', '{0} session(s) exported').replace('{0}', String(count)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_bulk_export', 'Error during bulk export'), 'error');
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleBulkExportZip = async () => {
    if (selectedConvIds.size === 0) return;
    const count = selectedConvIds.size;
    setIsBulkLoading(true);
    try {
      const blob = await exportConversationsZip(Array.from(selectedConvIds));
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `antigravity_selection_${count}_sessions.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 2000);
      setSelectedConvIds(new Set());
      setIsBulkMode(false);
      showToast(t('toast_bulk_zip_exported', '{0} session(s) exportées en ZIP').replace('{0}', String(count)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_bulk_export_zip', "Erreur lors de l'export ZIP"), 'error');
    } finally {
      setIsBulkLoading(false);
    }
  };

  const handleExportFilteredZip = async () => {
    const ids = filtered.map((c) => c.conversation_id);
    if (ids.length === 0) {
      showToast(t('no_sessions_to_export', 'Aucune session à exporter'), 'warning');
      return;
    }
    try {
      showToast(t('generating_zip', "Génération de l'archive ZIP en cours..."), 'info');
      const blob = await exportConversationsZip(ids);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `antigravity_export_${ids.length}_sessions.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 2000);
      showToast(t('toast_zip_exported', '{0} session(s) exportées en ZIP').replace('{0}', String(ids.length)), 'success');
    } catch (err: any) {
      showToast(err.message || t('err_export_zip', "Erreur lors de l'export ZIP"), 'error');
    }
  };

  // Keyboard shortcut: Delete to trigger bulk delete, Escape to exit bulk mode
  useEffect(() => {
    if (!isBulkMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      if (isInput) return;

      if (e.key === 'Delete' && selectedConvIds.size > 0) {
        e.preventDefault();
        handleBulkDelete();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setIsBulkMode(false);
        setSelectedConvIds(new Set());
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBulkMode, selectedConvIds, handleBulkDelete]);

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 md:hidden animate-fadeIn"
          onClick={onCloseMobile}
          aria-label={t("sidebar_close_aria", "Close sidebar")}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[85vw] max-w-[320px] md:static md:w-80 md:z-auto h-full border-r flex flex-col shrink-0 select-none transition-transform duration-300 ease-in-out md:translate-x-0 ${
          isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full md:translate-x-0'
        }`}
        style={{
          backgroundColor: 'var(--sidebar)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        {/* Brand Header */}
        <div
          className="h-14 px-4 border-b flex items-center justify-between transition-colors shrink-0 safe-pt"
          style={{
            borderColor: 'var(--border)',
            backgroundColor: 'var(--surface-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center shadow-xs p-1 shrink-0 transition-colors"
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--border)',
              }}
            >
              <AntigravityIcon size={22} />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="font-bold text-sm tracking-tight truncate font-sans"
                style={{ color: 'var(--strong)' }}
              >
                Antigravity
              </span>
              <span
                className="text-[9px] px-1.5 py-0.5 rounded font-sans font-semibold"
                style={{
                  backgroundColor: 'var(--accent-bg)',
                  color: 'var(--accent)',
                }}
              >
                WebUI
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Multi-selection Toggle Button */}
            <button
              type="button"
              onClick={() => {
                setIsBulkMode((prev) => {
                  if (prev) setSelectedConvIds(new Set());
                  return !prev;
                });
              }}
              className="p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center"
              style={{
                backgroundColor: isBulkMode ? 'var(--accent)' : 'var(--surface)',
                borderColor: isBulkMode ? 'var(--accent)' : 'var(--border)',
                color: isBulkMode ? '#ffffff' : 'var(--muted)',
              }}
              title={isBulkMode ? t("exit_bulk_mode", "Exit multiple selection mode") : t("bulk_selection_actions", "Multiple selection & bulk actions")}
              aria-label={isBulkMode ? t("exit_bulk_mode", "Exit multiple selection mode") : t("bulk_selection_actions", "Multiple selection & bulk actions")}
            >
              <CheckSquare className="w-4 h-4" />
            </button>

            {/* Import JSON button */}
            <input
              ref={importFileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleImportJSON}
            />
            <button
              type="button"
              onClick={() => importFileInputRef.current?.click()}
              className="p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center hover:opacity-100 opacity-80"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--muted)',
              }}
              title={t('import_session', 'Importer une session (JSON)')}
              aria-label={t('import_session', 'Importer une session (JSON)')}
            >
              <Upload className="w-4 h-4" />
            </button>

            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                  e.preventDefault();
                  onNewConversation();
                  onCloseMobile?.();
                }
              }}
              className="p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center no-underline"
              style={{
                backgroundColor: 'var(--accent-bg)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
              title={t('new_session', 'New session')}
              aria-label={t('new_session', 'New session')}
            >
              <Plus className="w-4 h-4" />
            </a>

            {/* Mobile Close Drawer Button */}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-1.5 rounded-lg border md:hidden transition-all cursor-pointer flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted)',
                }}
                title={t("close_menu", "Close menu")}
                aria-label={t("close_menu", "Close menu")}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

      {/* Workspace Selector Bar */}
      <div className="p-3 border-b shrink-0" style={{ borderColor: 'var(--border)' }}>
        <button
          onClick={onOpenWorkspaces}
          title={t('projects_workspace_studio_tooltip', 'Studio Projets & Workspaces (Ctrl+Alt+W)')}
          className="w-full p-2.5 rounded-xl transition-all text-left flex items-center justify-between cursor-pointer group shadow-xs hover:border-sky-500/50"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderGit2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] block uppercase tracking-wider font-semibold" style={{ color: 'var(--muted)' }}>
                  {t('active_workspace', 'Active Workspace')}
                </span>
                <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-surface-2 text-text-muted border border-border/50 hidden group-hover:inline-block">
                  Ctrl+Alt+W
                </span>
              </div>
              <p className="text-xs truncate font-mono font-medium" style={{ color: 'var(--strong)' }}>
                {currentWorkspace}
              </p>
            </div>
          </div>
          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform shrink-0" style={{ color: 'var(--muted)' }} />
        </button>
      </div>

      {/* Search Input & Advanced Filter Bar */}
      <div className="px-3 py-2 border-b space-y-2 shrink-0" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5" style={{ color: 'var(--muted)' }} />
            <input
              type="text"
              placeholder={t('search_sessions', 'Search sessions & content...')}
              value={searchFilter}
              onChange={(e) => handleSearchChange(e.target.value)}
              data-shortcut="search"
              className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs placeholder-slate-400 focus:outline-none transition-colors"
              style={{
                backgroundColor: 'var(--input-bg)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            />
            {searchFilter && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-2.5 top-2.5 hover:opacity-100 transition-opacity cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Toggle Filter Panel Button */}
          <button
            type="button"
            onClick={() => setIsFilterPanelOpen((prev) => !prev)}
            className={`p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center relative ${
              isFilterPanelOpen ? 'ring-2 ring-sky-500/30' : 'hover:border-sky-500/40'
            }`}
            style={{
              backgroundColor: isFilterPanelOpen || activeFilterCount > 0 ? 'var(--accent-bg)' : 'var(--surface)',
              borderColor: isFilterPanelOpen || activeFilterCount > 0 ? 'var(--accent)' : 'var(--border)',
              color: isFilterPanelOpen || activeFilterCount > 0 ? 'var(--accent)' : 'var(--muted)',
            }}
            title={t('filter_and_sort', 'Filtres avancés et tri')}
            aria-label={t('filter_and_sort', 'Filtres avancés et tri')}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* FTS Search Button */}
          <button
            type="button"
            onClick={() => {
              if (onOpenFtsSearch) onOpenFtsSearch();
              else window.dispatchEvent(new CustomEvent('open-fts-search'));
            }}
            className="p-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-center hover:border-indigo-500/50 hover:text-indigo-400 group"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--muted)',
            }}
            title={t('fts_search_shortcut', 'Recherche Plein-Texte FTS5 Cross-Sessions (Ctrl+Shift+K)')}
            aria-label={t('fts_search_aria', 'Recherche Plein-Texte FTS5')}
          >
            <span className="text-[10px] font-mono font-bold px-1 bg-indigo-500/10 text-indigo-400 rounded group-hover:bg-indigo-500/20">
              FTS
            </span>
          </button>
        </div>

        {/* Expandable Advanced Filter Drawer */}
        {isFilterPanelOpen && (
          <div
            className="p-2.5 rounded-xl border space-y-2.5 text-xs transition-all shadow-xs animate-fadeIn max-h-60 overflow-y-auto scrollbar-thin"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
            }}
          >
            {/* Sort Order Selector */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] uppercase font-semibold tracking-wider flex items-center gap-1" style={{ color: 'var(--muted)' }}>
                  <ArrowUpDown className="w-3 h-3" />
                  {t('sort_by', 'Tri')}
                </span>
                <span className="text-[10px] font-mono opacity-70">
                  {sortOrder === 'recent' ? t('sort_recent', 'Plus récent') : sortOrder === 'oldest' ? t('sort_oldest', 'Plus ancien') : sortOrder === 'alpha_asc' ? 'A → Z' : 'Z → A'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setSortOrder('recent')}
                  className="px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer text-left flex items-center justify-between"
                  style={{
                    backgroundColor: sortOrder === 'recent' ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                    borderColor: sortOrder === 'recent' ? 'var(--accent)' : 'var(--border)',
                    color: sortOrder === 'recent' ? 'var(--accent)' : 'var(--text)',
                  }}
                >
                  <span>{t('sort_recent', 'Plus récent')}</span>
                  {sortOrder === 'recent' && <Check className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSortOrder('oldest')}
                  className="px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer text-left flex items-center justify-between"
                  style={{
                    backgroundColor: sortOrder === 'oldest' ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                    borderColor: sortOrder === 'oldest' ? 'var(--accent)' : 'var(--border)',
                    color: sortOrder === 'oldest' ? 'var(--accent)' : 'var(--text)',
                  }}
                >
                  <span>{t('sort_oldest', 'Plus ancien')}</span>
                  {sortOrder === 'oldest' && <Check className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSortOrder('alpha_asc')}
                  className="px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer text-left flex items-center justify-between"
                  style={{
                    backgroundColor: sortOrder === 'alpha_asc' ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                    borderColor: sortOrder === 'alpha_asc' ? 'var(--accent)' : 'var(--border)',
                    color: sortOrder === 'alpha_asc' ? 'var(--accent)' : 'var(--text)',
                  }}
                >
                  <span>{t('sort_alpha_asc', 'Titre (A → Z)')}</span>
                  {sortOrder === 'alpha_asc' && <Check className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => setSortOrder('alpha_desc')}
                  className="px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer text-left flex items-center justify-between"
                  style={{
                    backgroundColor: sortOrder === 'alpha_desc' ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                    borderColor: sortOrder === 'alpha_desc' ? 'var(--accent)' : 'var(--border)',
                    color: sortOrder === 'alpha_desc' ? 'var(--accent)' : 'var(--text)',
                  }}
                >
                  <span>{t('sort_alpha_desc', 'Titre (Z → A)')}</span>
                  {sortOrder === 'alpha_desc' && <Check className="w-3 h-3" />}
                </button>
              </div>
            </div>

            {/* Date Range Selector */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] uppercase font-semibold tracking-wider flex items-center gap-1" style={{ color: 'var(--muted)' }}>
                  <Clock className="w-3 h-3" />
                  {t('date_range', 'Date')}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-[10px]">
                {(['all', 'today', '7d', '30d'] as const).map((dr) => {
                  const labels: Record<string, string> = {
                    all: t('date_all', 'Tout'),
                    today: t('today', 'Aujourd\'hui'),
                    '7d': '7j',
                    '30d': '30j',
                  };
                  const active = dateFilter === dr;
                  return (
                    <button
                      key={dr}
                      type="button"
                      onClick={() => setDateFilter(dr)}
                      className="py-1 rounded-md border font-medium text-center transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        color: active ? 'var(--accent)' : 'var(--muted)',
                        fontWeight: active ? 600 : 400,
                      }}
                    >
                      {labels[dr]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Project Filter */}
            {allProjects.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] uppercase font-semibold tracking-wider flex items-center gap-1" style={{ color: 'var(--muted)' }}>
                    <Folder className="w-3 h-3" />
                    {t('project', 'Projet')}
                  </span>
                  {projectFilter && (
                    <button
                      type="button"
                      onClick={() => setProjectFilter(null)}
                      className="text-[10px] text-sky-500 hover:underline cursor-pointer"
                    >
                      {t('clear', 'Effacer')}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto pr-0.5">
                  <button
                    type="button"
                    onClick={() => setProjectFilter(null)}
                    className="px-2 py-0.5 rounded-full text-[10px] border transition-colors cursor-pointer"
                    style={{
                      backgroundColor: projectFilter === null ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                      borderColor: projectFilter === null ? 'var(--accent)' : 'var(--border)',
                      color: projectFilter === null ? 'var(--accent)' : 'var(--muted)',
                      fontWeight: projectFilter === null ? 600 : 400,
                    }}
                  >
                    {t('all_projects', 'Tous les projets')}
                  </button>
                  {allProjects.map((proj) => {
                    const active = projectFilter?.toLowerCase() === proj.name.toLowerCase();
                    return (
                      <button
                        key={proj.name}
                        type="button"
                        onClick={() => setProjectFilter(active ? null : proj.name)}
                        className="px-2 py-0.5 rounded-full text-[10px] border transition-colors cursor-pointer flex items-center gap-1"
                        style={{
                          backgroundColor: active ? 'var(--accent-bg)' : 'var(--surface-subtle)',
                          borderColor: active ? proj.color : 'var(--border)',
                          color: active ? proj.color : 'var(--text)',
                          fontWeight: active ? 600 : 400,
                        }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: proj.color }} />
                        <span>{proj.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filter Drawer Footer: count, reset button, save view, and export filtered ZIP */}
            <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-1.5 text-[11px] font-mono" style={{ color: 'var(--muted)' }}>
                <span>{filtered.length} {t('sessions_count', 'session(s)')}</span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-rose-500 flex items-center gap-1 transition-colors cursor-pointer"
                    title={t('reset_filters', 'Réinitialiser tous les filtres')}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span className="text-[10px]">{t('reset', 'Reset')}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {(activeFilterCount > 0 || searchFilter.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewViewName('');
                      setShowSaveViewModal(true);
                    }}
                    className="px-2 py-1 rounded-lg text-[10px] font-medium border flex items-center gap-1 transition-colors cursor-pointer text-amber-500 hover:bg-amber-500/10"
                    style={{
                      borderColor: 'rgba(245, 158, 11, 0.3)',
                    }}
                    title={t('save_filters_tooltip', 'Sauvegarder cette combinaison de filtres')}
                  >
                    <BookmarkPlus className="w-3 h-3" />
                    <span>{t('save', 'Sauvegarder')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleExportFilteredZip}
                  disabled={filtered.length === 0}
                  className="px-2 py-1 rounded-lg text-[10px] font-medium border flex items-center gap-1 transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40"
                  style={{
                    borderColor: 'var(--border)',
                    color: 'var(--accent)',
                  }}
                  title={t('export_filtered_zip', 'Exporter ces sessions en archive ZIP')}
                >
                  <FileArchive className="w-3 h-3 text-amber-500" />
                  <span>ZIP ({filtered.length})</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Saved Filter Views Chips Bar */}
        {savedViews.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[10px] font-sans">
            <span className="text-[9px] uppercase font-bold tracking-wider opacity-60 flex items-center gap-0.5 shrink-0 pl-0.5 text-amber-500">
              <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
              {t('views_label', 'Vues :')}
            </span>
            {savedViews.map((v) => {
              const active = activeViewId === v.id;
              return (
                <div
                  key={v.id}
                  onClick={() => handleApplySavedView(v)}
                  className="group flex items-center gap-1 px-2 py-0.5 rounded-full border cursor-pointer whitespace-nowrap transition-all shadow-xs"
                  style={{
                    backgroundColor: active ? 'rgba(245, 158, 11, 0.15)' : 'var(--surface)',
                    borderColor: active ? '#F59E0B' : 'var(--border)',
                    color: active ? '#F59E0B' : 'var(--text)',
                    fontWeight: active ? 600 : 400,
                  }}
                  title={`Vue: ${v.name}`}
                >
                  <span>{v.name}</span>
                  <button
                    type="button"
                    onClick={(e) => handleDeleteSavedView(v.id, e)}
                    className="opacity-0 group-hover:opacity-100 hover:text-rose-500 transition-opacity ml-0.5 cursor-pointer"
                    title={t('delete_view_tooltip', 'Supprimer cette vue')}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Tag Filter Chips Bar */}
        {allTags.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[10px] font-mono">
            <button
              onClick={() => setSelectedTags([])}
              className="px-2 py-0.5 rounded-full whitespace-nowrap transition-colors cursor-pointer border font-semibold"
              style={{
                backgroundColor: selectedTags.length === 0 ? 'var(--accent-bg)' : 'var(--surface)',
                color: selectedTags.length === 0 ? 'var(--accent)' : 'var(--muted)',
                borderColor: selectedTags.length === 0 ? 'var(--accent)' : 'var(--border)',
              }}
            >
              #{t('all_tags_abbr', 'tous')}
            </button>
            {allTags.map((tag) => {
              const active = selectedTags.includes(tag.toLowerCase());
              return (
                <button
                  key={tag}
                  onClick={() => handleToggleTag(tag)}
                  className="px-2 py-0.5 rounded-full whitespace-nowrap transition-colors cursor-pointer border flex items-center gap-1"
                  style={{
                    backgroundColor: active ? 'rgba(16, 185, 129, 0.12)' : 'var(--surface)',
                    color: active ? '#10B981' : 'var(--muted)',
                    borderColor: active ? '#10B981' : 'var(--border)',
                    fontWeight: active ? 600 : 400,
                  }}
                >
                  <span>#{tag}</span>
                  {active && <Check className="w-2.5 h-2.5" />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Conversation List Section Header with Prominent Bulk Action Button */}
      <div
        className="px-3 py-2 flex items-center justify-between shrink-0 border-b select-none transition-colors"
        style={{
          borderColor: 'var(--border)',
          backgroundColor: isBulkMode ? 'var(--accent-bg)' : 'transparent',
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <MessageSquare className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="text-[11px] font-semibold uppercase tracking-wider truncate" style={{ color: 'var(--muted)' }}>
            {t('discussions', 'Discussions')} ({filtered.length})
          </span>
          {onRefreshConversations && (
            <button
              type="button"
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await onRefreshConversations();
                } finally {
                  setIsRefreshing(false);
                }
              }}
              className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              title={t('refresh_conversations', 'Rafraîchir les discussions')}
            >
              <RotateCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin text-sky-500' : ''}`} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setIsBulkMode((prev) => {
              if (prev) setSelectedConvIds(new Set());
              return !prev;
            });
          }}
          className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border shadow-xs ${
            isBulkMode
              ? 'ring-2 ring-sky-500/30'
              : 'hover:border-sky-500/50'
          }`}
          style={{
            backgroundColor: isBulkMode ? 'var(--accent)' : 'var(--surface)',
            borderColor: isBulkMode ? 'var(--accent)' : 'var(--border)',
            color: isBulkMode ? '#ffffff' : 'var(--strong)',
          }}
          title={isBulkMode ? t("exit_bulk_mode", "Exit multiple selection mode") : t("toggle_bulk_mode", "Toggle multiple selection & bulk actions")}
        >
          <CheckSquare className="w-3.5 h-3.5 shrink-0" />
          <span>{isBulkMode ? t('close_selection', 'Close selection') : t('bulk_actions', 'Bulk actions')}</span>
          {selectedConvIds.size > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/25 text-white font-bold ml-0.5">
              {selectedConvIds.size}
            </span>
          )}
        </button>
      </div>

      {/* Bulk Action Toolbar */}
      {isBulkMode && (
        <div
          className="p-2.5 border-b flex flex-col gap-2 shrink-0 transition-all shadow-xs"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Top row: Select All / Deselect, count, exit */}
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="flex items-center gap-1.5 font-medium px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer text-xs"
              style={{ color: 'var(--strong)' }}
            >
              {isAllSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-sky-500" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{isAllSelected ? t('deselect_all', 'Deselect all') : t('select_all', 'Select all')}</span>
            </button>

            <div className="flex items-center gap-2">
              <span
                className="text-[10px] font-mono px-2 py-0.5 rounded-full font-bold"
                style={{
                  backgroundColor: 'var(--accent-bg)',
                  color: 'var(--accent)',
                }}
              >
                {selectedConvIds.size} / {filtered.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsBulkMode(false);
                  setSelectedConvIds(new Set());
                }}
                className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
                title={t("exit_selection", "Exit selection")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Action buttons row */}
          <div className="flex flex-wrap items-center gap-1">
            {/* Pin */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={() => handleBulkPin(true)}
              className="flex-1 py-1.5 px-1 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--text)',
              }}
              title={t("pin_selection", "Pin selection")}
            >
              <Pin className="w-3 h-3 text-amber-500" />
              <span className="hidden sm:inline">{t("pin", "Pin")}</span>
            </button>

            {/* Unpin */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={() => handleBulkPin(false)}
              className="py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--text)',
              }}
              title={t("unpin_selection", "Unpin selection")}
            >
              <PinOff className="w-3 h-3 text-slate-400" />
              <span className="hidden sm:inline">{t("unpin", "Unpin")}</span>
            </button>

            {/* Tags */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={() => {
                setBulkTagInput('');
                setShowBulkTagModal(true);
              }}
              className="flex-1 py-1.5 px-1 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--text)',
              }}
              title={t("manage_tags", "Manage tags")}
            >
              <Tag className="w-3 h-3 text-emerald-500" />
              <span className="hidden sm:inline">{t('tags', 'Tags')}</span>
            </button>

            {/* Project */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={() => {
                setBulkProjectInput('');
                setBulkProjectColor('#3B82F6');
                setShowBulkProjectModal(true);
              }}
              className="flex-1 py-1.5 px-1 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--text)',
              }}
              title={t("assign_project", "Assign project")}
            >
              <Folder className="w-3 h-3 text-indigo-500" />
              <span className="hidden sm:inline">{t("project", "Project")}</span>
            </button>

            {/* Archive / Unarchive */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={() => handleBulkArchive(!isAllSelectedArchived)}
              className="py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--text)',
              }}
              title={isAllSelectedArchived ? t("unarchive_selection", "Unarchive selection") : t("archive_selection", "Archive selection")}
            >
              <Archive className="w-3 h-3 text-purple-500" />
              <span className="hidden sm:inline">{isAllSelectedArchived ? t('unarchive', 'Unarchive') : t('archive', 'Archive')}</span>
            </button>

            {/* Export JSON */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={handleBulkExport}
              className="py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--text)',
              }}
              title={t("export_selection_json", "Export selection to JSON")}
            >
              <Download className="w-3 h-3 text-sky-500" />
              <span className="hidden sm:inline">JSON</span>
            </button>

            {/* Export ZIP */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={handleBulkExportZip}
              className="py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: 'var(--surface)',
                color: 'var(--text)',
              }}
              title={t("export_selection_zip", "Exporter la sélection en archive ZIP (Markdown)")}
            >
              <FileArchive className="w-3 h-3 text-amber-500" />
              <span className="hidden sm:inline">ZIP</span>
            </button>

            {/* Delete */}
            <button
              type="button"
              disabled={selectedConvIds.size === 0 || isBulkLoading}
              onClick={handleBulkDelete}
              className="py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer hover:bg-red-500/10 text-red-500 font-semibold"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.3)',
                backgroundColor: 'rgba(239, 68, 68, 0.05)',
              }}
              title={t("delete_selection_permanently", "Permanently delete selection")}
            >
              {isBulkLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3 text-red-500" />}
              <span className="hidden sm:inline">{t('delete', 'Supprimer')}</span>
            </button>
          </div>

          {/* Helper hint */}
          <div className="text-[10px] text-center pt-0.5" style={{ color: 'var(--muted)' }}>
            {selectedConvIds.size === 0 ? (
              <span className="italic">{t('bulk_select_hint', '💡 Cochez les cases des conversations ci-dessous pour appliquer une action.')}</span>
            ) : (
              <span className="text-sky-500 font-medium">✓ {t("conversations_selected", "{0} conversation(s) selected").replace("{0}", String(selectedConvIds.size))}</span>
            )}
          </div>
        </div>
      )}

      {/* Grouped Conversation List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-3 scrollbar-thin">
        {filtered.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <span>
              {searchFilter || activeFilterCount > 0 ? t('no_sessions_match_filters', 'No sessions match filters.') : t('no_sessions_found', 'No sessions found.')}
            </span>
            {(searchFilter || activeFilterCount > 0) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-1 px-2.5 py-1 rounded-lg text-xs font-medium border text-sky-500 hover:bg-sky-500/10 transition-colors cursor-pointer flex items-center gap-1.5"
                style={{ borderColor: 'var(--border)' }}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('reset_filters', 'Réinitialiser tous les filtres')}</span>
              </button>
            )}
            {conversations.length === 0 && onRefreshConversations && (
              <button
                type="button"
                onClick={() => onRefreshConversations()}
                className="mt-1 px-2.5 py-1 rounded-lg text-xs font-medium border text-sky-500 hover:bg-sky-500/10 transition-colors cursor-pointer flex items-center gap-1.5"
                style={{ borderColor: 'var(--border)' }}
              >
                <RotateCw className="w-3 h-3" />
                <span>{t('refresh', 'Rafraîchir')}</span>
              </button>
            )}
          </div>
        ) : (
          groupedConversations.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-2 py-0.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                {group.label} ({group.items.length})
              </div>

              {group.items.map((conv) => {
                const isSelected = activeConversationId === conv.conversation_id;
                const isPinned = !!conv.pinned;
                const isBranch = !!conv.parent_conversation_id;
                const isBulkSelected = selectedConvIds.has(conv.conversation_id);

                return (
                  <div
                    key={conv.conversation_id}
                    role="button"
                    tabIndex={0}
                    className="group relative w-full text-left p-2.5 text-xs flex flex-col gap-1.5 border cursor-pointer select-none block"
                    style={{
                      borderRadius: 'var(--radius-lg)',
                      transition: `background-color var(--transition-fast) ease, border-color var(--transition-fast) ease, box-shadow var(--transition-fast) ease`,
                      backgroundColor: isBulkMode
                        ? isBulkSelected
                          ? 'var(--accent-bg)'
                          : 'transparent'
                        : isSelected
                        ? 'var(--surface)'
                        : 'transparent',
                      borderColor: isBulkMode
                        ? isBulkSelected
                          ? 'var(--accent)'
                          : 'transparent'
                        : isSelected
                        ? 'var(--accent)'
                        : 'transparent',
                      color: (isBulkMode ? isBulkSelected : isSelected) ? 'var(--strong)' : 'var(--text)',
                      boxShadow: (isSelected && !isBulkMode) || (isBulkMode && isBulkSelected) ? 'var(--shadow-sm)' : 'none',
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (isBulkMode) {
                          handleToggleCardSelection(conv.conversation_id);
                        } else {
                          onSelectConversation(conv.conversation_id);
                          onCloseMobile?.();
                        }
                      }
                    }}
                    onClick={(e) => {
                      if (isBulkMode) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleToggleCardSelection(conv.conversation_id);
                        return;
                      }
                      if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
                        e.preventDefault();
                        onSelectConversation(conv.conversation_id);
                        onCloseMobile?.();
                      }
                    }}
                  >
                    {/* Header line: Checkbox/Project color, icon, title, pin & more */}
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {isBulkMode ? (
                          <div
                            className="shrink-0 p-0.5 cursor-pointer flex items-center justify-center"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleToggleCardSelection(conv.conversation_id);
                            }}
                          >
                            {isBulkSelected ? (
                              <CheckSquare className="w-4 h-4 text-sky-500" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 hover:text-sky-500" />
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 shrink-0">
                            {/* Hover Checkbox to instantly start bulk selection */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsBulkMode(true);
                                setSelectedConvIds(new Set([conv.conversation_id]));
                              }}
                              className="w-4 h-4 rounded hidden group-hover:flex items-center justify-center text-slate-400 hover:text-sky-500 transition-colors cursor-pointer"
                              title={t("select_for_bulk", "Select for bulk actions")}
                            >
                              <Square className="w-3.5 h-3.5" />
                            </button>

                            {/* Normal icon (hidden on hover) */}
                            {conv.is_running ? (
                              <span className="relative flex h-2.5 w-2.5 shrink-0 group-hover:hidden" title={t("task_running_bg", "Task running in background...")}>
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                              </span>
                            ) : conv.projectColor ? (
                              <div
                                className="w-2.5 h-2.5 rounded-full shrink-0 group-hover:hidden"
                                style={{ backgroundColor: conv.projectColor }}
                                title={`${t('project', 'Project')}: ${conv.project || t('unnamed', 'Unnamed')}`}
                              />
                            ) : isBranch ? (
                              <span title={t('forked_session_hint', 'Session forked from a branch')} className="group-hover:hidden">
                                <GitBranch className="w-3 h-3 text-fuchsia-500 shrink-0" />
                              </span>
                            ) : (
                              <MessageSquare
                                className="w-3.5 h-3.5 shrink-0 group-hover:hidden"
                                style={{ color: isSelected ? 'var(--accent)' : 'var(--muted)' }}
                              />
                            )}
                          </div>
                        )}

                        <span className="truncate font-medium text-xs" style={{ color: (isBulkMode ? isBulkSelected : isSelected) ? 'var(--strong)' : 'var(--text)' }}>
                          {conv.customTitle || conv.title || `Session ${conv.conversation_id.substring(0, 8)}`}
                        </span>
                      </div>

                      {/* Right hover actions (only when not in bulk mode) */}
                      {!isBulkMode && (
                        <div className="flex items-center gap-1 shrink-0">
                          {onTogglePin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onTogglePin(conv.conversation_id, isPinned);
                              }}
                              className={`btn-icon !p-1 cursor-pointer ${
                                isPinned ? 'text-amber-500' : 'opacity-0 group-hover:opacity-100'
                              }`}
                              style={{ color: isPinned ? '#F59E0B' : undefined }}
                              title={isPinned ? t('unpin', 'Unpin') : t('pin_to_top', 'Pin to top')}
                            >
                              <Pin className={`w-3 h-3 ${isPinned ? 'fill-current' : ''}`} />
                            </button>
                          )}

                          {onEditSessionMeta && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onEditSessionMeta(conv);
                              }}
                              className="btn-icon !p-1 opacity-0 group-hover:opacity-100 cursor-pointer"
                              title={t("manage_tags_project_title", "Manage tags, project and title")}
                            >
                              <MoreVertical className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Search match snippet if any */}
                    {conv.match_snippet && (
                      <p
                        className="text-[10px] italic font-mono truncate pl-4.5 rounded px-1.5 py-0.5"
                        style={{
                          backgroundColor: 'var(--accent-bg)',
                          color: 'var(--accent)',
                        }}
                      >
                        {conv.match_snippet}
                      </p>
                    )}

                    {/* Metadata Sub-row: tags, step count, date */}
                    <div className="flex items-center justify-between text-[10px] pl-4.5 font-mono" style={{ color: 'var(--muted)' }}>
                      <div className="flex items-center gap-1 truncate max-w-[60%]">
                        {conv.project && (
                          <span
                            className="px-1.5 py-0.2 rounded text-[9px] font-sans font-medium"
                            style={{
                              backgroundColor: 'var(--surface-subtle)',
                              border: '1px solid var(--border)',
                              color: 'var(--text)',
                            }}
                          >
                            {conv.project}
                          </span>
                        )}
                        {(conv.tags || []).slice(0, 2).map((t) => (
                          <span key={t} className="text-[9px] text-emerald-500 font-medium">
                            #{t}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="flex items-center gap-0.5">
                          <Clock className="w-2.5 h-2.5" />
                          {parseSafeDate(conv.last_modified_time).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })}
                        </span>
                        <span>{conv.step_count}{t('steps_short', 'st')}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Footer Navigation: Compact, Space-Optimized & Collapsible */}
      <div
        className="border-t transition-colors shrink-0 flex flex-col"
        style={{
          backgroundColor: 'var(--surface-subtle)',
          borderColor: 'var(--border)',
        }}
      >
        {/* Tier 1: Quick Tools Strip (Takes only 34px!) */}
        <div className="p-1.5 flex items-center justify-between gap-1 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-1 min-w-0">
            {onOpenFiles && (
              <button
                type="button"
                onClick={onOpenFiles}
                className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                title={t('workspace_explorer', 'Explorateur Workspace')}
              >
                <HardDrive className="w-3.5 h-3.5 text-sky-500" />
              </button>
            )}
            {onOpenTasks && (
              <button
                type="button"
                onClick={onOpenTasks}
                className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                title={t('tasks_and_subagents', 'Tasks & Sub-agents')}
              >
                <Activity className="w-3.5 h-3.5 text-indigo-500" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenArtifacts}
              className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
              title={t('documents_and_artifacts', 'Documents & Artifacts')}
            >
              <FileText className="w-3.5 h-3.5 text-emerald-500" />
            </button>
            {onOpenCanvasStudio && (
              <button
                type="button"
                onClick={onOpenCanvasStudio}
                className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                title={t('canvas_documents', 'Canvas Documents Vivants')}
              >
                <Layers className="w-3.5 h-3.5 text-blue-500" />
              </button>
            )}
            {onOpenMcpCatalog && (
              <button
                type="button"
                onClick={onOpenMcpCatalog}
                className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                title={t('mcp_store', 'Store MCP (73)')}
              >
                <Package className="w-3.5 h-3.5 text-purple-500" />
              </button>
            )}
          </div>

          {/* Toggle All Studios & Tools Button */}
          <button
            type="button"
            onClick={toggleToolsExpanded}
            className={`px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-all cursor-pointer border ${
              isToolsExpanded
                ? 'bg-sky-500/10 text-sky-500 border-sky-500/30'
                : 'hover:bg-black/5 dark:hover:bg-white/5 border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
            title={isToolsExpanded ? t('collapse_studios', 'Réduire les studios') : t('expand_studios', 'Afficher tous les outils et studios (13)')}
          >
            <span>{t('studios', 'Studios')}</span>
            <span className="text-[9px] px-1 rounded-full bg-black/5 dark:bg-white/10 font-mono">13</span>
            <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${isToolsExpanded ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Tier 2: Expandable Studios Panel (2-column grid, max-h-52 so discussions never get squashed) */}
        {isToolsExpanded && (
          <div
            className="p-2 border-b grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto animate-fadeIn text-xs scrollbar-thin"
            style={{ borderColor: 'var(--border)' }}
          >
            {onOpenFiles && (
              <button
                type="button"
                onClick={onOpenFiles}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-sky-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-sky-500/10 border border-sky-500/20 flex items-center justify-center shrink-0">
                  <HardDrive className="w-3 h-3 text-sky-500" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_workspace', 'Workspace')}</span>
              </button>
            )}

            {onOpenTasks && (
              <button
                type="button"
                onClick={onOpenTasks}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-indigo-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  <Activity className="w-3 h-3 text-indigo-500" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_tasks', 'Tasks & Sub')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenArtifacts}
              className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-emerald-500/20"
              style={{ color: 'var(--text)' }}
            >
              <div className="w-5 h-5 rounded-md bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <FileText className="w-3 h-3 text-emerald-500" />
              </div>
              <span className="font-medium text-[11px] truncate">{t('studio_documents', 'Documents')}</span>
            </button>

            {onOpenCanvasStudio && (
              <button
                type="button"
                onClick={onOpenCanvasStudio}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-blue-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-blue-500/10 border border-blue-500/20 flex items-center justify-center shrink-0">
                  <Layers className="w-3 h-3 text-blue-500" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_canvas', 'Canvas')}</span>
              </button>
            )}

            {onOpenVectorMemory && (
              <button
                type="button"
                onClick={onOpenVectorMemory}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-purple-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-purple-500/10 border border-purple-500/20 flex items-center justify-center shrink-0">
                  <Brain className="w-3 h-3 text-purple-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_vector_memory', 'Mémoire Vec')}</span>
              </button>
            )}

            {onOpenMcpCatalog && (
              <button
                type="button"
                onClick={onOpenMcpCatalog}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-purple-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-purple-500/10 border border-purple-500/20 flex items-center justify-center shrink-0">
                  <Package className="w-3 h-3 text-purple-500" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_mcp_store', 'Store MCP')}</span>
              </button>
            )}

            {onOpenDoctor && (
              <button
                type="button"
                onClick={onOpenDoctor}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-cyan-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                  <Activity className="w-3 h-3 text-cyan-500" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_doctor', 'Doctor')}</span>
              </button>
            )}

            {onOpenAnalytics && (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-amber-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-3 h-3 text-amber-500" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_quotas', 'Quotas')}</span>
              </button>
            )}

            {onOpenRemoteAccess && (
              <button
                type="button"
                onClick={onOpenRemoteAccess}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-teal-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-teal-500/10 border border-teal-500/20 flex items-center justify-center shrink-0">
                  <Radio className="w-3 h-3 text-teal-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_remote_access', 'Accès Distant')}</span>
              </button>
            )}

            {onOpenGateway && (
              <button
                type="button"
                onClick={onOpenGateway}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-indigo-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-3 h-3 text-indigo-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_gateway', 'Passerelle')}</span>
              </button>
            )}

            {onOpenWorktreeDashboard && (
              <button
                type="button"
                onClick={onOpenWorktreeDashboard}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-amber-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <FolderGit2 className="w-3 h-3 text-amber-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_worktrees', 'Worktrees')}</span>
              </button>
            )}

            {onOpenDockerStudio && (
              <button
                type="button"
                onClick={onOpenDockerStudio}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-sky-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-sky-500/10 border border-sky-500/20 flex items-center justify-center shrink-0">
                  <Container className="w-3 h-3 text-sky-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_docker', 'Docker Studio')}</span>
              </button>
            )}

            {onOpenDatabaseStudio && (
              <button
                type="button"
                onClick={onOpenDatabaseStudio}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-emerald-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <Database className="w-3 h-3 text-emerald-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('studio_database', 'Base de données')}</span>
              </button>
            )}

            {onOpenOrchestrator && (
              <button
                type="button"
                onClick={onOpenOrchestrator}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-cyan-500/20"
                style={{ color: 'var(--text)' }}
              >
                <div className="w-5 h-5 rounded-md bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center shrink-0">
                  <Network className="w-3 h-3 text-cyan-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('orchestrator_title', 'Orchestrateur')}</span>
              </button>
            )}

            {onOpenCheckpointStudio && (
              <button
                type="button"
                onClick={onOpenCheckpointStudio}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-amber-500/20"
                style={{ color: 'var(--text)' }}
                title={t('checkpoint_studio_title', 'Checkpoints & Rewind (Ctrl+Alt+C)')}
              >
                <div className="w-5 h-5 rounded-md bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                  <History className="w-3 h-3 text-amber-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('checkpoint_nav_label', 'Checkpoints')}</span>
              </button>
            )}

            {onOpenCoordinator && (
              <button
                type="button"
                onClick={onOpenCoordinator}
                className="p-1.5 rounded-lg text-left flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer transition-colors border border-transparent hover:border-indigo-500/20"
                style={{ color: 'var(--text)' }}
                title={t('coordinator_title_shortcut', 'Coordinator & Pipelines (Ctrl+Alt+M)')}
              >
                <div className="w-5 h-5 rounded-md bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  <Boxes className="w-3 h-3 text-indigo-400" />
                </div>
                <span className="font-medium text-[11px] truncate">{t('coordinator_nav_label', 'Coordinator')}</span>
              </button>
            )}
          </div>
        )}

        {/* Compact Account & Model Bar */}
        <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] border-b" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={onOpenGoogleAccount || onOpenSettings}
            className="flex items-center gap-1.5 py-0.5 px-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer min-w-0 max-w-[55%]"
            title={activeGoogleAccount?.email ? t('active_google_account', 'Active Google account: {0}').replace('{0}', activeGoogleAccount.email) : t('manage_google_accounts', 'Manage Google accounts')}
          >
            <div className="w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 bg-white shadow-xs p-0.5">
              <svg viewBox="0 0 24 24" className="w-2.5 h-2.5">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"/>
                <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
              </svg>
            </div>
            <span className="truncate font-mono text-[10px]" style={{ color: 'var(--text)' }}>
              {activeGoogleAccount?.email ? activeGoogleAccount.email.split('@')[0] : 'Google'}
            </span>
          </button>

          <div className="flex items-center gap-1 font-mono text-[10px] shrink-0" style={{ color: 'var(--muted)' }}>
            <span className="truncate max-w-[85px]" title={activeModel}>{activeModel.replace('Gemini ', '')}</span>
            {activeEffort && (
              <span className="px-1 py-0.2 rounded border text-[8px] font-bold uppercase" style={{ backgroundColor: 'var(--accent-bg)', borderColor: 'var(--accent)', color: 'var(--accent)' }}>
                {activeEffort}
              </span>
            )}
          </div>
        </div>

        {/* Bottom System Actions Bar */}
        <div className="p-2 flex items-center justify-between text-xs shrink-0">
          <button
            type="button"
            onClick={updateAvailable && onOpenUpdates ? onOpenUpdates : onOpenSettings}
            className="p-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 relative"
            style={{ color: 'var(--muted)' }}
            title={updateAvailable ? t('update_available_click', 'Update available! Click to view.') : t('settings', 'Settings')}
          >
            <SettingsIcon className="w-4 h-4" />
            <span className="text-[11px] font-medium" style={{ color: 'var(--text)' }}>
              {t('settings', 'Settings')}
            </span>
            {updateAvailable && (
              <span
                className="ml-0.5 px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-amber-500 text-black leading-none animate-pulse shrink-0"
                title={t("update_available", "Update available")}
              >
                {t("update_short", "Update")}
              </span>
            )}
          </button>

          <div className="flex items-center gap-1">
            {/* 15-Language Selector Button */}
            {onOpenLanguages && (
              <button
                type="button"
                onClick={onOpenLanguages}
                className="p-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1 hover:bg-black/5 dark:hover:bg-white/5"
                style={{ color: 'var(--muted)' }}
                title={t('language_available', 'Language: {0} (15 languages available)').replace('{0}', currentLangObj?.label || 'English')}
              >
                <span className="text-xs">{currentLangObj?.flag || '🌐'}</span>
                <span className="text-[10px] font-mono uppercase">{lang}</span>
              </button>
            )}

            {/* Help & Shortcuts Button */}
            {onOpenHelp && (
              <button
                type="button"
                onClick={onOpenHelp}
                className="p-1.5 rounded-lg transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                style={{ color: 'var(--muted)' }}
                title={t('help_and_shortcuts', 'Help & Shortcuts (/help)')}
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsThemePopoverOpen((prev) => !prev)}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isThemePopoverOpen ? 'bg-amber-500/20 text-amber-400' : 'hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              style={{ color: isThemePopoverOpen ? 'var(--accent)' : 'var(--muted)' }}
              title={t("change_visual_theme", "Quickly change visual theme")}
            >
              <Palette className="w-4 h-4" />
            </button>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="p-1.5 rounded-lg transition-colors cursor-pointer hover:text-rose-500 hover:bg-rose-500/10"
                style={{ color: 'var(--muted)' }}
                title={t('logout', 'Logout')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bulk Tagging Modal */}
      {showBulkTagModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl p-5 shadow-2xl border space-y-4 animate-scaleUp"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                  <Tag className="w-4 h-4 text-emerald-500" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm" style={{ color: 'var(--strong)' }}>
                    {t("bulk_tags", "Bulk tags")}
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                    {t("apply_to_n_sessions", "Apply to {0} selected sessions").replace("{0}", String(selectedConvIds.size))}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBulkTagModal(false)}
                className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text)' }}>
                  {t("tags_comma_separated", "Tags (comma separated):")}
                </label>
                <input
                  type="text"
                  placeholder={t('bulk_tag_placeholder', 'e.g. frontend, release-v2, bugfix')}
                  value={bulkTagInput}
                  onChange={(e) => setBulkTagInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs focus:outline-none transition-colors"
                  style={{
                    backgroundColor: 'var(--input-bg)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                  autoFocus
                />
              </div>

              {/* Suggestions from existing tags */}
              {allTags.length > 0 && (
                <div>
                  <label className="text-[11px] block mb-1 font-medium" style={{ color: 'var(--muted)' }}>
                    {t('existing_suggestions', 'Suggestions existantes :')}
                  </label>
                  <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                    {allTags.map((tTag) => (
                      <button
                        key={tTag}
                        type="button"
                        onClick={() => {
                          const current = bulkTagInput.split(',').map((s) => s.trim()).filter(Boolean);
                          if (!current.includes(tTag)) {
                            setBulkTagInput(current.concat(tTag).join(', '));
                          }
                        }}
                        className="px-2 py-0.5 rounded-full text-[10px] font-mono border hover:border-emerald-500/50 transition-colors cursor-pointer"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }}
                      >
                        #{tTag}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Mode choice */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-medium block" style={{ color: 'var(--text)' }}>
                  {t('application_mode', "Mode d'application :")}
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setBulkTagMode('add')}
                    className="p-2 rounded-xl border text-left transition-all cursor-pointer"
                    style={{
                      borderColor: bulkTagMode === 'add' ? 'var(--accent)' : 'var(--border)',
                      backgroundColor: bulkTagMode === 'add' ? 'var(--accent-bg)' : 'transparent',
                      color: bulkTagMode === 'add' ? 'var(--accent)' : 'var(--text)',
                    }}
                  >
                    <div className="font-semibold text-xs">{t('add', 'Ajouter')}</div>
                    <div className="text-[10px] opacity-80">{t('keep_current_tags', 'Conserve les tags actuels')}</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkTagMode('replace')}
                    className="p-2 rounded-xl border text-left transition-all cursor-pointer"
                    style={{
                      borderColor: bulkTagMode === 'replace' ? 'var(--accent)' : 'var(--border)',
                      backgroundColor: bulkTagMode === 'replace' ? 'var(--accent-bg)' : 'transparent',
                      color: bulkTagMode === 'replace' ? 'var(--accent)' : 'var(--text)',
                    }}
                  >
                    <div className="font-semibold text-xs">{t('replace', 'Remplacer')}</div>
                    <div className="text-[10px] opacity-80">{t('replace_all_tags', 'Remplace tous les tags')}</div>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setShowBulkTagModal(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-medium border hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                {t('cancel', 'Annuler')}
              </button>
              <button
                type="button"
                disabled={isBulkLoading}
                onClick={handleApplyBulkTags}
                className="px-4 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                }}
              >
                {isBulkLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{t('apply', 'Appliquer')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Project Assignment Modal */}
      {showBulkProjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className="w-full max-w-md rounded-2xl p-5 shadow-2xl border space-y-4 animate-scaleUp"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
                  <Folder className="w-4 h-4 text-indigo-500" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm" style={{ color: 'var(--strong)' }}>
                    {t('assign_project', 'Assigner un projet')}
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                    {t("apply_to_n_sessions", "Apply to {0} selected sessions").replace("{0}", String(selectedConvIds.size))}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBulkProjectModal(false)}
                className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text)' }}>
                  {t('project_name', 'Project name:')}
                </label>
                <input
                  type="text"
                  placeholder={t('bulk_project_placeholder', 'e.g. LeadForge, E-Commerce, Refactor')}
                  value={bulkProjectInput}
                  onChange={(e) => setBulkProjectInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs focus:outline-none transition-colors"
                  style={{
                    backgroundColor: 'var(--input-bg)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                  autoFocus
                />
              </div>

              {/* Color presets */}
              <div>
                <label className="text-xs font-medium block mb-1.5" style={{ color: 'var(--text)' }}>
                  {t('project_color_label', 'Couleur du projet :')}
                </label>
                <div className="flex items-center gap-2">
                  {['#3B82F6', '#10B981', '#8B5CF6', '#F59E0B', '#EF4444', '#EC4899', '#06B6D4', '#64748B'].map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setBulkProjectColor(color)}
                      className={`w-6 h-6 rounded-full transition-transform cursor-pointer flex items-center justify-center shadow-xs ${
                        bulkProjectColor === color ? 'scale-125 ring-2 ring-offset-2 ring-sky-500' : 'hover:scale-110'
                      }`}
                      style={{ backgroundColor: color }}
                    >
                      {bulkProjectColor === color && <Check className="w-3 h-3 text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => handleApplyBulkProject(true)}
                disabled={isBulkLoading}
                className="px-3 py-1.5 rounded-xl text-xs font-medium border border-rose-500/20 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                title={t("remove_project_all_selected", "Remove project assignment from all selected sessions")}
              >
                {t('unlink_project', 'Dissocier le projet')}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkProjectModal(false)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-medium border hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  {t('cancel', 'Annuler')}
                </button>
                <button
                  type="button"
                  disabled={isBulkLoading || !bulkProjectInput.trim()}
                  onClick={() => handleApplyBulkProject(false)}
                  className="px-4 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: '#ffffff',
                  }}
                >
                  {isBulkLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{t('apply', 'Appliquer')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick Theme Popover */}
      <QuickThemePopover
        isOpen={isThemePopoverOpen}
        onClose={() => setIsThemePopoverOpen(false)}
      />

      {/* Save Filter View Modal */}
      {showSaveViewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div
            className="w-full max-w-sm rounded-2xl p-5 shadow-2xl border space-y-4 animate-scaleUp"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                  <BookmarkPlus className="w-4 h-4 text-amber-500" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm" style={{ color: 'var(--strong)' }}>
                    {t('save_view', 'Sauvegarder la vue')}
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                    {filtered.length} {t('sessions_match', 'session(s) correspondent')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSaveViewModal(false)}
                className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium block mb-1" style={{ color: 'var(--text)' }}>
                  {t('view_name_label', 'Nom de la vue :')}
                </label>
                <input
                  type="text"
                  placeholder={t('saved_views_placeholder', 'Ex: Bugs Frontend, Projet Alpha, 7 derniers jours...')}
                  value={newViewName}
                  onChange={(e) => setNewViewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveCurrentView();
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs focus:outline-none transition-colors"
                  style={{
                    backgroundColor: 'var(--input-bg)',
                    borderColor: 'var(--border)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                  }}
                  autoFocus
                />
              </div>

              {/* Suggestions */}
              <div>
                <span className="text-[10px] uppercase font-semibold tracking-wider block mb-1" style={{ color: 'var(--muted)' }}>
                  {t('quick_ideas', 'Idées rapides :')}
                </span>
                <div className="flex flex-wrap gap-1">
                  {[
                    { key: 'recent_tasks', label: t('view_preset_recent_tasks', 'Tâches récentes') },
                    { key: 'bugs_fixes', label: t('view_preset_bugs_fixes', 'Bugs & Fixes') },
                    { key: 'active_project', label: t('view_preset_active_project', 'Projet actif') },
                    { key: 'code_review', label: t('view_preset_code_review', 'Revue de code') },
                    { key: 'favorites', label: t('view_preset_favorites', 'Favoris') },
                  ].map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => setNewViewName(preset.label)}
                      className="px-2 py-0.5 rounded-full text-[10px] border transition-colors cursor-pointer"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Active criteria summary */}
              <div className="p-2.5 rounded-xl border space-y-1 text-[11px]" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}>
                <div className="text-[10px] uppercase font-semibold" style={{ color: 'var(--muted)' }}>{t('saved_criteria_prefix', 'Critères enregistrés :')}</div>
                {selectedTags.length > 0 && <div>{t('tags_colon', 'Tags :')} <span className="font-mono text-emerald-400">{selectedTags.map(t => `#${t}`).join(', ')}</span></div>}
                {projectFilter && <div>{t('project_prefix', 'Projet :')} <span className="font-medium text-sky-400">{projectFilter}</span></div>}
                {dateFilter !== 'all' && <div>{t('period_prefix', 'Période :')} <span className="font-medium">{dateFilter}</span></div>}
                {sortOrder !== 'recent' && <div>{t('sort_colon', 'Tri :')} <span className="font-medium">{sortOrder}</span></div>}
                {searchFilter && <div>{t('search_prefix', 'Recherche :')} <span className="italic">"{searchFilter}"</span></div>}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setShowSaveViewModal(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-medium border hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                {t('cancel', 'Annuler')}
              </button>
              <button
                type="button"
                disabled={!newViewName.trim()}
                onClick={handleSaveCurrentView}
                className="px-4 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: '#ffffff',
                }}
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>{t('save', 'Enregistrer')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
    </>
  );
});

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  X, 
  Settings as SettingsIcon, 
  Cpu, 
  Shield, 
  Save, 
  Check, 
  Plus, 
  Trash2, 
  Lock, 
  Unlock, 
  Boxes, 
  KeyRound, 
  ShieldCheck, 
  ChevronRight, 
  ChevronLeft,
  BookOpen,
  Palette,
  Globe,
  ExternalLink,
  RefreshCw,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  Terminal,
  Type,
  MessageSquare,
  Download,
  Upload,
  Pin,
  Archive,
  Tag,
  Folder,
  FolderTree,
  FileText,
  Keyboard,
  RotateCcw,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Leaf,
  Gauge,
  CheckSquare,
  Square,
  RotateCw,
  Search,
  FileCode2,
  Brain,
  Sparkles
} from 'lucide-react';
import type { AppSettings, ModelOption, EffortLevel, Conversation } from '../types';
import { 
  fetchSettings, 
  saveSettings, 
  fetchSkills, 
  fetchSkillDetail, 
  updatePassword,
  fetchGoogleAccounts,
  switchGoogleAccount,
  deleteGoogleAccount,
  startGoogleLogin,
  submitGoogleAuthCode,
  cancelGoogleLogin,
  updateConversationMetadata,
  deleteConversation,
  exportConversationHtml,
  exportConversationMarkdown,
  exportConversationJSON,
  importConversation,
  triggerFileDownload,
  fetchSystemVersion,
  checkSystemUpdate,
  applySystemUpdate,
  fetchApiKeys,
  createApiKey,
  deleteApiKey,
  bulkDeleteApiKeys,
  bulkRotateApiKeys,
  toggleSkillPin,
  triggerSkillCuratorSweep,
  type ApiKeyItem,
  type GoogleAccountInfo,
  type GoogleAccountsResponse,
  type SystemVersionInfo,
  type UpdateCheckResult
} from '../services/api';
import { ContinuousMemoryStudio } from './ContinuousMemoryStudio';
import { 
  AVAILABLE_THEMES, 
  AVAILABLE_SKINS, 
  getStoredTheme, 
  getStoredSkin, 
  applyAppearance, 
  getStoredFontSize, 
  setFontSize, 
  type ThemeMode, 
  type FontSizeOption 
} from '../services/theme';
import { useI18n, SUPPORTED_LANGUAGES } from '../services/i18n';
import { showConfirm } from '../services/dialog';
import { showToast } from '../services/toast';
import { copyText } from '../utils/codeBlockUtils';

export const GoogleIcon = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24">
    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"/>
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"/>
    <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
  </svg>
);

export type SettingsTab = 'models' | 'permissions' | 'files' | 'memory' | 'skills' | 'security' | 'appearance' | 'languages' | 'google' | 'conversation' | 'updates' | 'api_keys';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  models: ModelOption[];
  currentModel: string;
  onModelSaved: (modelId: string, effort?: EffortLevel) => void;
  initialTab?: SettingsTab;
  onGoogleAccountChanged?: (account: GoogleAccountInfo | null) => void;
  activeConversation?: Conversation | null;
  onClearHistory?: () => void;
  onDeleteConversation?: (convId: string) => void;
  onConversationUpdated?: () => void;
}

const MODEL_DESCRIPTIONS: Record<string, { desc: string; descKey?: string; badge: string; badgeKey?: string; iconColor: string }> = {
  'gemini-4-hydrogen': { desc: 'Next-generation flagship model with adaptive reasoning effort (Low to XHigh).', descKey: 'model_gemini_4_hydrogen', badge: 'Flagship', badgeKey: 'badge_recommended', iconColor: 'text-sky-400 bg-sky-500/10 border-sky-500/30' },
  'gemini-3.8-flash': { desc: 'Ultra-fast, high performance and versatile. Ideal for daily development.', descKey: 'model_gemini_38', badge: 'Recommended', badgeKey: 'badge_recommended', iconColor: 'text-sky-400 bg-sky-500/10 border-sky-500/30' },
  'gemini-3.7-flash': { desc: 'Fast, robust code generation with solid reasoning.', descKey: 'model_gemini_37', badge: 'Fast', badgeKey: 'badge_fast', iconColor: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30' },
  'gemini-3.6-flash': { desc: 'Lightweight and highly responsive model for simple tasks.', descKey: 'model_gemini_36', badge: 'Light', badgeKey: 'badge_light', iconColor: 'text-teal-400 bg-teal-500/10 border-teal-500/30' },
  'gemini-3.1-pro': { desc: 'Deep reasoning for complex architectures and large refactoring.', descKey: 'model_gemini_31', badge: 'Expert', badgeKey: 'badge_expert', iconColor: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30' },
  'claude-sonnet-4-6': { desc: 'Excellence in code analysis and native Thinking reasoning.', descKey: 'model_claude_sonnet', badge: 'Thinking', iconColor: 'text-purple-400 bg-purple-500/10 border-purple-500/30' },
  'claude-opus-4-6-thinking': { desc: 'Maximum reflection capabilities for demanding algorithmic problems.', descKey: 'model_claude_opus', badge: 'Premium', badgeKey: 'badge_premium', iconColor: 'text-fuchsia-400 bg-fuchsia-500/10 border-fuchsia-500/30' },
  'gpt-oss-120b': { desc: 'High performance 120B open-weights model.', descKey: 'model_gpt_oss', badge: 'Open-OSS', iconColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' },
};

const CONV_PALETTE = ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#6366f1', '#a855f7', '#ec4899', '#06b6d4'] as const;

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  models,
  currentModel,
  onModelSaved,
  initialTab,
  onGoogleAccountChanged,
  activeConversation,
  onClearHistory,
  onDeleteConversation,
  onConversationUpdated
}) => {
  const { lang, setLanguage, t } = useI18n();
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab || 'models');
  const [settings, setSettings] = useState<AppSettings>({});
  const [selectedModelId, setSelectedModelId] = useState(currentModel);
  const [selectedEffort, setSelectedEffort] = useState<EffortLevel>('low');
  const [currentTheme, setCurrentTheme] = useState<ThemeMode>(getStoredTheme());
  const [currentSkin, setCurrentSkin] = useState<string>(getStoredSkin());
  const [currentFontSize, setCurrentFontSize] = useState<FontSizeOption>(getStoredFontSize());
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // System Update state (Hermes architecture)
  const [systemVersion, setSystemVersion] = useState<SystemVersionInfo | null>(null);
  const [updateCheck, setUpdateCheck] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateProgressMsg, setUpdateProgressMsg] = useState<string | null>(null);

  // Conversation state
  const [convTitle, setConvTitle] = useState(() => activeConversation ? (activeConversation.customTitle || activeConversation.title || '') : '');
  const [convProject, setConvProject] = useState(() => activeConversation?.project || '');
  const [convProjectColor, setConvProjectColor] = useState<string>(() => activeConversation?.projectColor || CONV_PALETTE[0]);
  const [convTagsStr, setConvTagsStr] = useState(() => (activeConversation?.tags || []).join(', '));
  const [convPinned, setConvPinned] = useState(() => !!activeConversation?.pinned);
  const [convArchived, setConvArchived] = useState(() => !!activeConversation?.archived);
  const [convSaving, setConvSaving] = useState(false);
  const [convExporting, setConvExporting] = useState(false);
  const convFileInputRef = useRef<HTMLInputElement>(null);

  // Send key mode
  const [sendKeyMode, setSendKeyMode] = useState<'enter' | 'ctrlEnter'>(() => {
    return (typeof window !== 'undefined' && localStorage.getItem('antigravity_send_key') === 'ctrlEnter') ? 'ctrlEnter' : 'enter';
  });

  const handleSetSendKeyMode = (mode: 'enter' | 'ctrlEnter') => {
    setSendKeyMode(mode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('antigravity_send_key', mode);
    }
    showToast(t('toast_send_shortcut_set', 'Send shortcut set to: {0}').replace('{0}', mode === 'ctrlEnter' ? 'Ctrl/Cmd+Enter' : 'Enter'), 'info');
  };

  const prevConvIdRef = useRef(activeConversation?.conversation_id);
  useEffect(() => {
    if (activeConversation?.conversation_id !== prevConvIdRef.current) {
      prevConvIdRef.current = activeConversation?.conversation_id;
      // oxlint-disable-next-line react/set-state-in-effect
      setConvTitle(activeConversation?.customTitle || activeConversation?.title || '');
      setConvProject(activeConversation?.project || '');
      setConvProjectColor(activeConversation?.projectColor || CONV_PALETTE[0]);
      setConvTagsStr((activeConversation?.tags || []).join(', '));
      setConvPinned(!!activeConversation?.pinned);
      setConvArchived(!!activeConversation?.archived);
    }
  }, [activeConversation]);

  const handleSaveConvMeta = async () => {
    if (!activeConversation) return;
    setConvSaving(true);
    try {
      const parsedTags = convTagsStr
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      await updateConversationMetadata(activeConversation.conversation_id, {
        customTitle: convTitle.trim(),
        project: convProject.trim(),
        projectColor: convProjectColor,
        tags: parsedTags,
        pinned: convPinned,
        archived: convArchived
      });
      if (onConversationUpdated) {
        onConversationUpdated();
      }
      showToast(t('toast_session_meta_saved', 'Session metadata saved.'), 'success');
    } catch (e: any) {
      showToast(t('err_save_session_meta', 'Error saving metadata: {0}').replace('{0}', e.message), 'error');
    } finally {
      setConvSaving(false);
    }
  };

  const handleExportConv = async (format: 'markdown' | 'json' | 'html') => {
    if (!activeConversation) return;
    setConvExporting(true);
    try {
      if (format === 'markdown') {
        const blob = await exportConversationMarkdown(activeConversation.conversation_id);
        triggerFileDownload(blob, `session_${activeConversation.conversation_id.slice(0, 8)}.md`);
      } else if (format === 'html') {
        const blob = await exportConversationHtml(activeConversation.conversation_id);
        triggerFileDownload(blob, `session_${activeConversation.conversation_id.slice(0, 8)}.html`);
      } else {
        const blob = await exportConversationJSON(activeConversation.conversation_id);
        triggerFileDownload(blob, `session_${activeConversation.conversation_id.slice(0, 8)}.json`);
      }
      showToast(t('toast_export_downloaded', 'Export {0} downloaded').replace('{0}', format.toUpperCase()), 'success');
    } catch (e: any) {
      showToast(t('err_export', 'Error exporting: {0}').replace('{0}', e.message), 'error');
    } finally {
      setConvExporting(false);
    }
  };

  const handleImportFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = JSON.parse(text);
      const res = await importConversation(payload);
      showToast(t('toast_session_imported_success', 'Session "{0}" importée avec succès !').replace('{0}', res.title), 'success');
      if (onConversationUpdated) {
        onConversationUpdated();
      }
    } catch (err: any) {
      showToast(t('toast_import_error', "Erreur lors de l'import : {0}").replace('{0}', err.message), 'error');
    } finally {
      if (convFileInputRef.current) {
        convFileInputRef.current.value = '';
      }
    }
  };

  const handleClearChatHistory = async () => {
    if (!activeConversation) return;
    const ok = await showConfirm({
      title: t('confirm_clear_history_title', 'Clear history'),
      message: t('confirm_clear_history_msg', 'Do you really want to clear all messages in the active conversation?'),
      confirmText: t('clear_btn', 'Clear'),
      destructive: true
    });
    if (ok) {
      if (onClearHistory) onClearHistory();
      showToast(t('toast_history_cleared', 'Message history cleared.'), 'success');
      onClose();
    }
  };

  const loadUpdateInfo = async (force: boolean = false) => {
    setCheckingUpdate(true);
    try {
      const [ver, upd] = await Promise.all([
        fetchSystemVersion(),
        checkSystemUpdate(force)
      ]);
      setSystemVersion(ver);
      setUpdateCheck(upd);
      if (force) {
        if (upd.update_available) {
          showToast(t('toast_update_available_commits', 'Update available: {0} new commit(s)').replace('{0}', String(upd.behind)), 'info');
        } else {
          showToast(t('toast_up_to_date', 'Antigravity WebUI is up to date!'), 'success');
        }
      }
    } catch (err: any) {
      showToast(t('err_update_check', 'Error checking updates: {0}').replace('{0}', err.message), 'error');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleTriggerApplyUpdate = async () => {
    const ok = await showConfirm({
      title: t('confirm_update_title', 'Update Antigravity WebUI'),
      message: t('confirm_update_msg', 'Do you want to install update from GitHub (origin/main)? The server will pull changes, rebuild frontend, and restart service automatically.'),
      confirmText: t('confirm_update_btn', 'Install update'),
      destructive: false
    });
    if (!ok) return;

    setApplyingUpdate(true);
    setUpdateProgressMsg(t('update_progress_download', 'Downloading changes from GitHub and building...'));
    try {
      const res = await applySystemUpdate();
      setUpdateProgressMsg(res.message || t('update_progress_restarting', 'Update successful! Restarting server...'));
      showToast(t('toast_update_success_reload', 'Update applied successfully! Reloading...'), 'success');
      setTimeout(() => {
        window.location.reload();
      }, 4000);
    } catch (err: any) {
      showToast(t('err_update_apply', 'Update failed: {0}').replace('{0}', err.message), 'error');
      setUpdateProgressMsg(null);
    } finally {
      setApplyingUpdate(false);
    }
  };

  const handleDeleteActiveConv = async () => {
    if (!activeConversation) return;
    const ok = await showConfirm({
      title: t('confirm_delete_session_title', 'Supprimer la session'),
      message: t('confirm_delete_session_msg', 'Supprimer définitivement la session « {0} » ? Cette action est irréversible.').replace('{0}', convTitle || activeConversation.title || activeConversation.conversation_id.slice(0, 8)),
      confirmText: t('confirm_delete_session_btn', 'Supprimer définitivement'),
      destructive: true
    });
    if (ok) {
      try {
        await deleteConversation(activeConversation.conversation_id);
        showToast(t('toast_session_deleted', 'Session deleted.'), 'success');
        if (onDeleteConversation) onDeleteConversation(activeConversation.conversation_id);
        if (onConversationUpdated) onConversationUpdated();
        onClose();
      } catch (e: any) {
        showToast(t('err_session_delete', 'Error deleting session: {0}').replace('{0}', e.message), 'error');
      }
    }
  };

  // Permission rules state
  const [allowRules, setAllowRules] = useState<string[]>([]);
  const [newRuleType, setNewRuleType] = useState<string>('command');
  const [newRuleValue, setNewRuleValue] = useState<string>('*');

  // Skills state
  const [skills, setSkills] = useState<any[]>([]);
  const [selectedSkill, setSelectedSkill] = useState<any | null>(null);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [curatorSweeping, setCuratorSweeping] = useState(false);

  // Security state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState(false);

  // Google accounts state
  const [googleData, setGoogleData] = useState<GoogleAccountsResponse | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleSwitching, setGoogleSwitching] = useState<string | null>(null);
  const [googleLoginSession, setGoogleLoginSession] = useState<{ sessionId: string; authUrl: string } | null>(null);
  const [googleAuthCode, setGoogleAuthCode] = useState('');
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleSuccess, setGoogleSuccess] = useState<string | null>(null);

  // API Keys state for External Applications (Cursor, LangChain, OpenAI compat)
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [loadingApiKeys, setLoadingApiKeys] = useState(false);
  const [creatingApiKey, setCreatingApiKey] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [selectedKeyIds, setSelectedKeyIds] = useState<Set<string>>(new Set());
  const [keySearch, setKeySearch] = useState('');
  const [keyFilter, setKeyFilter] = useState<'all' | 'used' | 'unused'>('all');
  const [bulkOperating, setBulkOperating] = useState(false);

  const filteredApiKeys = useMemo(() => {
    return apiKeys.filter(k => {
      const q = keySearch.toLowerCase().trim();
      const matchesSearch = !q || 
        k.name.toLowerCase().includes(q) || 
        k.masked_key.toLowerCase().includes(q) ||
        k.id.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (keyFilter === 'used') return !!k.last_used_at;
      if (keyFilter === 'unused') return !k.last_used_at;
      return true;
    });
  }, [apiKeys, keySearch, keyFilter]);

  const handleToggleSelectKey = (id: string) => {
    setSelectedKeyIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAllKeys = () => {
    const allFilteredSelected = filteredApiKeys.length > 0 && filteredApiKeys.every(k => selectedKeyIds.has(k.id));
    if (allFilteredSelected) {
      setSelectedKeyIds(prev => {
        const next = new Set(prev);
        filteredApiKeys.forEach(k => next.delete(k.id));
        return next;
      });
    } else {
      setSelectedKeyIds(prev => {
        const next = new Set(prev);
        filteredApiKeys.forEach(k => next.add(k.id));
        return next;
      });
    }
  };

  const handleBulkDeleteKeys = async () => {
    const ids = Array.from(selectedKeyIds);
    if (ids.length === 0) return;
    const ok = await showConfirm({
      title: t('confirm_bulk_revoke_title', 'Révoquer les clés sélectionnées'),
      message: t('confirm_bulk_revoke_msg', 'Voulez-vous vraiment révoquer définitivement {0} clé(s) d\'API sélectionnée(s) ? Les applications externes connectées perdront immédiatement l\'accès.').replace('{0}', String(ids.length)),
      confirmText: t('revoke_btn', 'Révoquer'),
      destructive: true
    });
    if (!ok) return;

    setBulkOperating(true);
    try {
      const res = await bulkDeleteApiKeys(ids);
      showToast(t('toast_bulk_delete_success', '{0} clé(s) d\'API révoquée(s) avec succès').replace('{0}', String(res.deleted_count)), 'success');
      setSelectedKeyIds(prev => {
        const next = new Set(prev);
        ids.forEach(id => next.delete(id));
        return next;
      });
      await loadApiKeys();
    } catch (e: any) {
      showToast(t('err_bulk_delete', 'Erreur révocation groupée: {0}').replace('{0}', e.message), 'error');
    } finally {
      setBulkOperating(false);
    }
  };

  const handleBulkRotateKeys = async () => {
    const ids = Array.from(selectedKeyIds);
    if (ids.length === 0) return;
    const ok = await showConfirm({
      title: t('confirm_bulk_rotate_title', 'Régénérer les clés sélectionnées'),
      message: t('confirm_bulk_rotate_msg', 'Une nouvelle valeur secrète sera générée pour {0} clé(s) d\'API sélectionnée(s). Les anciennes clés deviendront immédiatement invalides. Continuer ?').replace('{0}', String(ids.length)),
      confirmText: t('rotate_btn', 'Régénérer'),
      destructive: false
    });
    if (!ok) return;

    setBulkOperating(true);
    try {
      const res = await bulkRotateApiKeys(ids);
      showToast(t('toast_bulk_rotate_success', '{0} clé(s) d\'API régénérée(s) avec succès').replace('{0}', String(res.count)), 'success');
      // Automatically reveal rotated keys so the user can copy the new values
      const newReveals: Record<string, boolean> = {};
      res.rotated_keys.forEach(k => { newReveals[k.id] = true; });
      setRevealedKeys(prev => ({ ...prev, ...newReveals }));
      await loadApiKeys();
    } catch (e: any) {
      showToast(t('err_bulk_rotate', 'Erreur régénération groupée: {0}').replace('{0}', e.message), 'error');
    } finally {
      setBulkOperating(false);
    }
  };

  const handleBulkCopyKeys = async (format: 'env' | 'list') => {
    const selected = apiKeys.filter(k => selectedKeyIds.has(k.id));
    if (selected.length === 0) return;
    let text = '';
    const baseUrl = typeof window !== 'undefined' ? `${window.location.origin}/v1` : 'http://localhost:8000/v1';
    if (format === 'env') {
      text = selected.map(k => {
        const varPrefix = k.name.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
        return `# ${k.name} (Antigravity Gateway)\n${varPrefix}_BASE_URL="${baseUrl}"\n${varPrefix}_API_KEY="${k.key}"`;
      }).join('\n\n');
    } else {
      text = selected.map(k => `${k.name}: ${k.key}`).join('\n');
    }
    await handleCopyText(text, format === 'env' ? t('env_config_bulk', 'Configuration .env groupée') : t('keys_bulk', 'Clés d\'API sélectionnées'));
  };

  const handleBulkExportKeys = (format: 'env' | 'json') => {
    const selected = apiKeys.filter(k => selectedKeyIds.has(k.id));
    if (selected.length === 0) return;
    const baseUrl = typeof window !== 'undefined' ? `${window.location.origin}/v1` : 'http://localhost:8000/v1';
    let content = '';
    let filename = `antigravity-api-keys-${new Date().toISOString().slice(0, 10)}`;
    let mime = 'text/plain';

    if (format === 'json') {
      filename += '.json';
      mime = 'application/json';
      content = JSON.stringify({
        exported_at: new Date().toISOString(),
        base_url_openai: baseUrl,
        base_url_native: typeof window !== 'undefined' ? `${window.location.origin}/api/v1/agent/run` : 'http://localhost:8000/api/v1/agent/run',
        keys: selected.map(k => ({
          id: k.id,
          name: k.name,
          key: k.key,
          created_at: k.created_at,
          last_used_at: k.last_used_at
        }))
      }, null, 2);
    } else {
      filename += '.env';
      content = `# Antigravity Universal API Gateway Configuration\n# Exported: ${new Date().toISOString()}\n\nOPENAI_BASE_URL="${baseUrl}"\n\n` +
        selected.map(k => {
          const varPrefix = k.name.toUpperCase().replace(/[^A-Z0-9_]/g, '_');
          return `# ${k.name}\n${varPrefix}_API_KEY="${k.key}"`;
        }).join('\n\n');
    }

    const blob = new Blob([content], { type: mime });
    triggerFileDownload(blob, filename);
    showToast(t('toast_keys_exported', 'Fichier {0} exporté avec succès').replace('{0}', filename), 'success');
  };

  const handleBulkToggleReveal = () => {
    const selected = apiKeys.filter(k => selectedKeyIds.has(k.id));
    const allRevealed = selected.length > 0 && selected.every(k => !!revealedKeys[k.id]);
    setRevealedKeys(prev => {
      const next = { ...prev };
      selected.forEach(k => {
        next[k.id] = !allRevealed;
      });
      return next;
    });
  };

  const loadApiKeys = useCallback(async () => {
    setLoadingApiKeys(true);
    try {
      const res = await fetchApiKeys();
      setApiKeys(res.api_keys || []);
    } catch (e: any) {
      showToast(t('err_load_api_keys', 'Erreur chargement clés API: {0}').replace('{0}', e.message), 'error');
    } finally {
      setLoadingApiKeys(false);
    }
  }, [t]);

  const handleCreateApiKey = async () => {
    if (!newKeyName.trim()) {
      showToast(t('toast_enter_key_name', 'Please enter a name for the key (e.g., Cursor, LangChain)'), 'info');
      return;
    }
    setCreatingApiKey(true);
    try {
      const res = await createApiKey(newKeyName.trim());
      setNewKeyName('');
      showToast(t('toast_api_key_created', 'API key "{0}" generated successfully!').replace('{0}', res.api_key.name), 'success');
      await loadApiKeys();
    } catch (e: any) {
      showToast(t('err_create_api_key', 'Error creating API key: {0}').replace('{0}', e.message), 'error');
    } finally {
      setCreatingApiKey(false);
    }
  };

  const handleDeleteApiKey = async (keyId: string, name: string) => {
    const ok = await showConfirm({
      title: t('confirm_revoke_key_title', 'Revoke API key'),
      message: t('confirm_revoke_key_msg', 'Do you really want to revoke key "{0}"? External apps using it will lose access.').replace('{0}', name),
      confirmText: t('confirm_revoke_key_btn', 'Revoke key'),
      destructive: true
    });
    if (!ok) return;
    try {
      await deleteApiKey(keyId);
      showToast(t('toast_key_revoked', 'API key revoked successfully.'), 'success');
      setSelectedKeyIds(prev => {
        const next = new Set(prev);
        next.delete(keyId);
        return next;
      });
      await loadApiKeys();
    } catch (e: any) {
      showToast(t('err_key_revoke', 'Error revoking key: {0}').replace('{0}', e.message), 'error');
    }
  };

  const handleCopyText = async (text: string, label?: string) => {
    const lbl = label || t('text_label', 'Texte');
    const ok = await copyText(text);
    if (ok) {
      showToast(t('toast_copied_to_clipboard', '{0} copied to clipboard!').replace('{0}', lbl), 'success');
    } else {
      showToast(t('toast_copy_failed', 'Impossible de copier dans le presse-papier'), 'error');
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadApiKeys();
    }
  }, [isOpen, loadApiKeys]);

  // Horizontal tabs scroll management
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkTabsScroll = () => {
    const el = tabsContainerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 6);
  };

  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(checkTabsScroll, 120);
      window.addEventListener('resize', checkTabsScroll);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', checkTabsScroll);
      };
    }
  }, [isOpen, activeTab]);

  const handleScrollTabs = (direction: 'left' | 'right') => {
    const el = tabsContainerRef.current;
    if (!el) return;
    const distance = 200;
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth'
    });
    setTimeout(checkTabsScroll, 250);
  };

  const prevIsOpenRef = useRef(false);

  const handleTabClick = (tab: SettingsTab, e: React.MouseEvent<HTMLButtonElement>) => {
    setActiveTab(tab);
    const container = tabsContainerRef.current;
    if (container) {
      const button = e.currentTarget;
      const targetScroll = button.offsetLeft - (container.clientWidth / 2) + (button.clientWidth / 2);
      container.scrollTo({ left: targetScroll, behavior: 'smooth' });
    }
  };

  const loadGoogleAccounts = useCallback(async () => {
    setGoogleLoading(true);
    try {
      const data = await fetchGoogleAccounts();
      setGoogleData(data);
      if (onGoogleAccountChanged) {
        onGoogleAccountChanged(data.active_account);
      }
    } catch (e: any) {
      console.error('Failed to load Google accounts:', e);
    } finally {
      setGoogleLoading(false);
    }
  }, [onGoogleAccountChanged]);

  const handleSwitchGoogleAccount = async (email: string) => {
    setGoogleSwitching(email);
    setGoogleError(null);
    try {
      const res = await switchGoogleAccount(email);
      setGoogleSuccess(t('toast_google_account_switched', 'Compte Google basculé sur {0}').replace('{0}', email));
      await loadGoogleAccounts();
      if (onGoogleAccountChanged) {
        onGoogleAccountChanged(res.active_account);
      }
      setTimeout(() => setGoogleSuccess(null), 3000);
    } catch (e: any) {
      setGoogleError(e.message || t('err_switch_account', 'Erreur lors du changement de compte'));
    } finally {
      setGoogleSwitching(null);
    }
  };

  const handleDeleteGoogleAccount = async (email: string) => {
    if (!(await showConfirm({ title: t('confirm_delete_google_account_title', 'Supprimer le compte Google'), message: t('confirm_delete_google_account_msg', 'Supprimer le compte {0} des comptes enregistrés ?').replace('{0}', email), confirmText: t('confirm_delete_btn', 'Supprimer'), destructive: true }))) return;
    try {
      await deleteGoogleAccount(email);
      await loadGoogleAccounts();
    } catch (e: any) {
      setGoogleError(e.message || t('err_delete_account', 'Erreur suppression compte'));
    }
  };

  const handleStartGoogleLogin = async () => {
    setGoogleLoading(true);
    setGoogleError(null);
    try {
      const res = await startGoogleLogin();
      setGoogleLoginSession({ sessionId: res.session_id, authUrl: res.auth_url });
    } catch (e: any) {
      setGoogleError(e.message || t('err_start_login_session', 'Impossible de démarrer la session de connexion'));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmitGoogleCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleLoginSession || !googleAuthCode.trim()) return;
    setGoogleSubmitting(true);
    setGoogleError(null);
    try {
      const res = await submitGoogleAuthCode(googleLoginSession.sessionId, googleAuthCode.trim());
      setGoogleSuccess(res.message || t('toast_new_google_connected', 'Nouveau compte Google connecté avec succès !'));
      setGoogleLoginSession(null);
      setGoogleAuthCode('');
      await loadGoogleAccounts();
      if (onGoogleAccountChanged) {
        onGoogleAccountChanged(res.active_account);
      }
      setTimeout(() => setGoogleSuccess(null), 4000);
    } catch (e: any) {
      setGoogleError(e.message || t('err_invalid_expired_code', 'Code invalide ou expiré'));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleCancelGoogleLogin = async () => {
    if (googleLoginSession) {
      await cancelGoogleLogin(googleLoginSession.sessionId).catch(() => {});
      setGoogleLoginSession(null);
      setGoogleAuthCode('');
      loadGoogleAccounts();
    }
  };

  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      const tabToUse = initialTab || 'models';
      setActiveTab(tabToUse);
      setSelectedModelId(currentModel);
      setSkillsLoading(true);
      setGoogleLoading(true);

      if (tabToUse === 'updates') {
        loadUpdateInfo(false);
      }

      fetchSettings().then((s) => {
        setSettings(s);
        if (s.model) {
          const match = models.find(
            (m) =>
              m.name === s.model ||
              m.id === s.model ||
              (s.model ? s.model.includes(m.name) || s.model.includes(m.id) : false)
          );
          if (match) {
            setSelectedModelId(match.id);
            const effs = match.supported_efforts || [];
            if (s.effort && (effs.length === 0 || effs.includes(s.effort))) {
              setSelectedEffort(s.effort as EffortLevel);
            } else {
              const lowerModel = s.model.toLowerCase();
              if (lowerModel.includes('xhigh')) setSelectedEffort('xhigh');
              else if (lowerModel.includes('low')) setSelectedEffort('low');
              else if (lowerModel.includes('medium') || lowerModel.includes('med')) setSelectedEffort('medium');
              else if (lowerModel.includes('high')) setSelectedEffort('high');
              else setSelectedEffort((match.default_effort as EffortLevel) || 'high');
            }
          }
        }
        if (s.permissions?.allow) {
          setAllowRules(s.permissions.allow);
        }
      });

      // Load skills
      fetchSkills()
        .then((items) => setSkills(items))
        .catch((err) => console.error('Error loading skills:', err))
        .finally(() => setSkillsLoading(false));

      // Load Google accounts
      fetchGoogleAccounts()
        .then((data) => {
          setGoogleData(data);
          if (onGoogleAccountChanged) {
            onGoogleAccountChanged(data.active_account);
          }
        })
        .catch((err) => console.error('Failed to load Google accounts:', err))
        .finally(() => setGoogleLoading(false));
    }
    prevIsOpenRef.current = isOpen;
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTab, currentModel, models, onGoogleAccountChanged]);

  const activeModelObj = models.find((m) => m.id === selectedModelId);
  const supportedEfforts = activeModelObj ? activeModelObj.supported_efforts : [];

  const handleSelectModel = (modelId: string) => {
    setSelectedModelId(modelId);
    const found = models.find((m) => m.id === modelId);
    if (found && found.default_effort) {
      setSelectedEffort(found.default_effort as any);
    }
  };

  const applyProfile = (profile: 'full' | 'standard' | 'strict') => {
    if (profile === 'full') {
      setAllowRules(['command(*)', 'write_file(/)', 'read_file(/)', 'read_url(*)']);
    } else if (profile === 'standard') {
      setAllowRules(['command(git *)', 'command(npm *)', 'write_file(/root/workspace/*)', 'read_file(/root/*)', 'read_url(*)']);
    } else if (profile === 'strict') {
      setAllowRules(['read_file(/root/*)', 'read_url(*)']);
    }
  };

  const toggleDirectRule = (ruleToToggle: string) => {
    if (allowRules.includes(ruleToToggle)) {
      setAllowRules(allowRules.filter((r) => r !== ruleToToggle));
    } else {
      setAllowRules([...allowRules, ruleToToggle]);
    }
  };

  const removeRule = (rule: string) => {
    setAllowRules(allowRules.filter((r) => r !== rule));
  };

  const addCustomRule = () => {
    if (!newRuleValue.trim()) return;
    const ruleString = `${newRuleType}(${newRuleValue.trim()})`;
    if (!allowRules.includes(ruleString)) {
      setAllowRules([...allowRules, ruleString]);
    }
    setNewRuleValue('*');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const match = models.find((m) => m.id === selectedModelId);
      const concreteModelName = match?.name || selectedModelId;

      const updatedSettings = {
        ...settings,
        model: concreteModelName,
        effort: selectedEffort,
        permissions: {
          ...settings.permissions,
          allow: allowRules
        }
      };

      const updated = await saveSettings(updatedSettings);
      setSettings(updated);
      onModelSaved(selectedModelId, selectedEffort);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setPwdError(t('err_passwords_mismatch', 'Les mots de passe ne correspondent pas'));
      return;
    }
    if (newPassword.length < 8) {
      setPwdError(t('err_password_min_length', 'Le mot de passe doit comporter au moins 8 caractères'));
      return;
    }

    setPwdLoading(true);
    setPwdError(null);
    try {
      await updatePassword(oldPassword, newPassword);
      setPwdSuccess(true);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPwdSuccess(false), 3000);
    } catch (err: any) {
      setPwdError(err.message || t('err_change_password', 'Erreur lors du changement de mot de passe'));
    } finally {
      setPwdLoading(false);
    }
  };

  const viewSkillDetail = async (skill: any) => {
    try {
      const detail = await fetchSkillDetail(skill.id);
      setSelectedSkill(detail);
    } catch (e) {
      console.warn('Error fetching skill detail:', e);
      setSelectedSkill(skill);
    }
  };

  const handleToggleSkillPin = async (skillId: string, currentPinned: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await toggleSkillPin(skillId, !currentPinned);
      setSkills((prev) =>
        prev.map((s) => (s.id === skillId ? { ...s, pinned: res.pinned } : s))
      );
      showToast(res.pinned ? t('skill_pinned', 'Skill épinglée (protégée du curateur)') : t('skill_unpinned', 'Skill désépinglée'), 'success');
    } catch (err: any) {
      showToast(t('err_pin_skill', 'Erreur: {0}').replace('{0}', err.message), 'error');
    }
  };

  const handleCuratorSweep = async () => {
    setCuratorSweeping(true);
    try {
      const res = await triggerSkillCuratorSweep();
      const updated = await fetchSkills();
      setSkills(updated);
      showToast(
        t('curator_sweep_done', 'Curator: {0} archivée(s), {1} examinée(s)').replace('{0}', String(res.archived_count)).replace('{1}', String(res.swept_count)),
        'success'
      );
    } catch (err: any) {
      showToast(t('err_curator_sweep', 'Erreur sweep: {0}').replace('{0}', err.message), 'error');
    } finally {
      setCuratorSweeping(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md animate-fadeIn p-2 sm:p-4">
      <div
        className="w-[780px] max-w-full max-h-[96dvh] sm:max-h-[90vh] rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col border"
        style={{
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--border)',
          color: 'var(--text)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 sm:px-6 py-3.5 sm:py-4 border-b flex items-center justify-between shrink-0 safe-pt"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-500 shrink-0">
              <SettingsIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight truncate" style={{ color: 'var(--strong)' }}>{t('antigravity_configuration', 'Configuration Antigravity')}</h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>{t("models_reasoning_sub", "AI models, permissions, skills and security")}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl transition-colors cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 shrink-0 ml-1"
            style={{ color: 'var(--muted)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs with Horizontal Scroll & Quick Navigation Controls */}
        <div
          className="relative flex items-center border-b shrink-0 select-none group/tabs"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Scroll Left Button */}
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => handleScrollTabs('left')}
              className="absolute left-0 z-20 h-full px-1.5 flex items-center justify-center transition-all cursor-pointer shadow-md animate-fadeIn backdrop-blur-md"
              style={{
                background: 'linear-gradient(to right, var(--surface-subtle) 75%, transparent)',
                color: 'var(--text)'
              }}
              title={t('scroll_left', 'Défiler vers la gauche')}
            >
              <span
                className="p-1 rounded-lg border flex items-center justify-center shadow-xs hover:scale-105 transition-transform"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border2)',
                  color: 'var(--accent-text)'
                }}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </span>
            </button>
          )}

          <div
            ref={tabsContainerRef}
            onScroll={checkTabsScroll}
            className="flex px-3 sm:px-6 pr-10 gap-2 shrink-0 overflow-x-auto tabs-horizontal-scroll scroll-smooth w-full py-0.5"
          >
            <button
              onClick={(e) => handleTabClick('conversation', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'conversation'
                  ? 'border-sky-500 text-sky-600 dark:text-sky-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>{t('tab_session_export', 'Session & Export')}</span>
              {activeConversation && (
                <span className="text-[10px] bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/30 px-1.5 py-0.2 rounded-full font-mono max-w-[100px] truncate">
                  {activeConversation.customTitle || activeConversation.title || activeConversation.conversation_id.slice(0, 6)}
                </span>
              )}
            </button>

            <button
              onClick={(e) => handleTabClick('models', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'models'
                  ? 'border-sky-500 text-sky-600 dark:text-sky-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>{t("models_reasoning", "Models & Reasoning")}</span>
            </button>

            <button
              onClick={(e) => {
                handleTabClick('google', e);
                loadGoogleAccounts();
              }}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'google'
                  ? 'border-blue-500 text-blue-600 dark:text-blue-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <GoogleIcon className="w-4 h-4" />
              <span>{t('tab_google_account', 'Compte Google')}</span>
              {googleData?.active_account && (
                <span className="text-[10px] bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30 px-1.5 py-0.2 rounded-full font-mono max-w-[120px] truncate">
                  {googleData.active_account.email.split('@')[0]}
                </span>
              )}
            </button>

            <button
              onClick={(e) => handleTabClick('permissions', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'permissions'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>{t("permission_rules", "Permission Rules")}</span>
              <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/60 px-1.5 py-0.2 rounded-full font-mono font-bold">
                {allowRules.length}
              </span>
            </button>

            <button
              onClick={(e) => handleTabClick('files', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'files'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <FolderTree className="w-4 h-4 text-amber-500" />
              <span>{t('tab_file_manager', 'Explorateur & Fichiers')}</span>
            </button>

            <button
              onClick={(e) => handleTabClick('memory', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'memory'
                  ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Brain className="w-4 h-4 text-cyan-500" />
              <span>{t('tab_memory', 'Mémoire Continue')}</span>
              <span className="text-[10px] bg-cyan-100 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-400 border border-cyan-300 dark:border-cyan-800/60 px-1.5 py-0.2 rounded-full font-mono font-bold">
                USER / MEM
              </span>
            </button>

            <button
              onClick={(e) => handleTabClick('skills', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'skills'
                  ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Boxes className="w-4 h-4" />
              <span>{t('tab_skills', 'Skills')} ({skills.length})</span>
            </button>

            <button
              onClick={(e) => handleTabClick('security', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'security'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>{t("security_access", "Security & Access")}</span>
            </button>

            <button
              onClick={(e) => {
                handleTabClick('api_keys', e);
                loadApiKeys();
              }}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'api_keys'
                  ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Code2 className="w-4 h-4 text-emerald-500" />
              <span>{t("external_api_keys", "External API Keys")}</span>
              <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800/60 px-1.5 py-0.2 rounded-full font-mono font-bold">
                {apiKeys.length}
              </span>
            </button>

            <button
              onClick={(e) => handleTabClick('appearance', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'appearance'
                  ? 'border-purple-500 text-purple-600 dark:text-purple-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>{t("appearance_themes", "Appearance & Themes")}</span>
            </button>

            <button
              onClick={(e) => handleTabClick('languages', e)}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'languages'
                  ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>{t('tab_languages', 'Langues')} ({SUPPORTED_LANGUAGES.find(l => l.code === lang)?.flag || '🌐'})</span>
            </button>

            <button
              onClick={(e) => {
                handleTabClick('updates', e);
                loadUpdateInfo(false);
              }}
              className={`py-3 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'updates'
                  ? 'border-sky-500 text-sky-600 dark:text-sky-400 font-bold'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${checkingUpdate ? 'animate-spin text-sky-500' : ''}`} />
              <span>{t("updates", "Updates")}</span>
              {updateCheck?.update_available ? (
                <span className="text-[10px] bg-amber-500/20 text-amber-500 border border-amber-500/30 px-1.5 py-0.2 rounded-full font-mono font-bold animate-pulse">
                  {t("update_available_badge", "Update available")}
                </span>
              ) : (
                <span className="text-[10px] opacity-60 font-mono">
                  v{systemVersion?.version || '0.2.4'}
                </span>
              )}
            </button>
          </div>

          {/* Scroll Right Button */}
          {canScrollRight && (
            <button
              type="button"
              onClick={() => handleScrollTabs('right')}
              className="absolute right-0 z-20 h-full px-1.5 flex items-center justify-center transition-all cursor-pointer shadow-md animate-fadeIn backdrop-blur-md"
              style={{
                background: 'linear-gradient(to left, var(--surface-subtle) 75%, transparent)',
                color: 'var(--text)'
              }}
              title={t('scroll_right', 'Défiler vers la droite')}
            >
              <span
                className="p-1 rounded-lg border flex items-center justify-center shadow-xs hover:scale-105 transition-transform"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border2)',
                  color: 'var(--accent-text)'
                }}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
        </div>

        {/* Tab Content (Scrollable) */}
        <div
          className="flex-1 overflow-y-auto p-6 space-y-6 text-xs transition-colors"
          style={{
            backgroundColor: 'var(--bg)',
            color: 'var(--text)',
          }}
        >
          {activeTab === 'conversation' && (
            <div className="space-y-6">
              {/* Tab Header */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                  <MessageSquare className="w-4 h-4 text-sky-500" />
                  <span>{t("active_session_data", "Active Session & Conversation Data")}</span>
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  {t("manage_metadata_desc", "Manage metadata, export full history in Markdown or JSON, or import external sessions.")}
                </p>
              </div>

              {!activeConversation ? (
                <div
                  className="p-8 rounded-2xl border text-center space-y-2"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <MessageSquare className="w-8 h-8 mx-auto opacity-30 text-sky-500" />
                  <p className="text-xs font-medium" style={{ color: 'var(--strong)' }}>
                    {t("no_active_session", "No active session selected")}
                  </p>
                  <p className="text-[11px] max-w-sm mx-auto" style={{ color: 'var(--muted)' }}>
                    {t("select_chat_sidebar", "Select a chat in the sidebar or create a new one to configure metadata and export data.")}
                  </p>
                </div>
              ) : (
                <>
                  {/* Session Overview Badge */}
                  <div
                    className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>
                          {convTitle || activeConversation.title || t('untitled_conversation', 'Discussion sans titre')}
                        </span>
                        {convPinned && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/30 flex items-center gap-1 font-mono">
                            <Pin className="w-2.5 h-2.5" /> {t("pinned", "Pinned")}
                          </span>
                        )}
                        {convArchived && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/30 flex items-center gap-1 font-mono">
                            <Archive className="w-2.5 h-2.5" /> {t("archived", "Archived")}
                          </span>
                        )}
                        {convProject && (
                          <span
                            className="text-[10px] px-2 py-0.5 rounded-full font-mono flex items-center gap-1 border"
                            style={{
                              backgroundColor: `${convProjectColor}18`,
                              borderColor: `${convProjectColor}40`,
                              color: convProjectColor,
                            }}
                          >
                            <Folder className="w-2.5 h-2.5" />
                            {convProject}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] font-mono" style={{ color: 'var(--muted)' }}>
                        ID : {activeConversation.conversation_id} · {activeConversation.step_count || 0} {t('messages_count', 'messages')}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleSaveConvMeta}
                        disabled={convSaving}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-white transition-all cursor-pointer flex items-center gap-1.5 shadow-xs hover:opacity-90 disabled:opacity-50"
                        style={{ backgroundColor: 'var(--accent)' }}
                      >
                        {convSaving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>{t('save', 'Enregistrer')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Metadata Form */}
                  <div
                    className="p-4 sm:p-5 rounded-2xl border space-y-4 shadow-xs"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--strong)' }}>
                      {t("session_properties", "Session Properties")}
                    </h4>

                    {/* Title */}
                    <div>
                      <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--muted)' }}>
                        {t("custom_title", "Custom title")}
                      </label>
                      <input
                        type="text"
                        value={convTitle}
                        onChange={(e) => setConvTitle(e.target.value)}
                        placeholder={t("title_placeholder_example", "e.g., REST API Development LeadForge")}
                        className="w-full px-3 py-2 rounded-xl text-xs focus:outline-none transition-colors font-medium"
                        style={{
                          backgroundColor: 'var(--input-bg)',
                          border: '1px solid var(--border)',
                          color: 'var(--text)',
                        }}
                      />
                    </div>

                    {/* Project & Color */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] font-medium block mb-1 flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                          <Folder className="w-3 h-3 text-sky-500" />
                          <span>{t("associated_project", "Associated project")}</span>
                        </label>
                        <input
                          type="text"
                          value={convProject}
                          onChange={(e) => setConvProject(e.target.value)}
                          placeholder={t('project_example_placeholder', 'ex: LeadForge, Client, Refactoring')}
                          className="w-full px-3 py-2 rounded-xl text-xs focus:outline-none transition-colors"
                          style={{
                            backgroundColor: 'var(--input-bg)',
                            border: '1px solid var(--border)',
                            color: 'var(--text)',
                          }}
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-medium block mb-1.5 flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                          <Palette className="w-3 h-3 text-amber-500" />
                          <span>{t('project_color', 'Couleur du projet')}</span>
                        </label>
                        <div className="flex items-center gap-2 pt-0.5">
                          {CONV_PALETTE.map((color) => (
                            <button
                              key={color}
                              type="button"
                              onClick={() => setConvProjectColor(color)}
                              className={`w-6 h-6 rounded-full transition-transform cursor-pointer flex items-center justify-center shadow-xs ${
                                convProjectColor === color ? 'scale-125 ring-2 ring-offset-2 ring-sky-500' : 'hover:scale-110'
                              }`}
                              style={{ backgroundColor: color }}
                            >
                              {convProjectColor === color && <Check className="w-3 h-3 text-white" />}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Tags */}
                    <div>
                      <label className="text-[11px] font-medium block mb-1 flex items-center gap-1.5" style={{ color: 'var(--muted)' }}>
                        <Tag className="w-3 h-3 text-emerald-500" />
                        <span>{t("tags_comma_sep", "Tags (comma separated)")}</span>
                      </label>
                      <input
                        type="text"
                        value={convTagsStr}
                        onChange={(e) => setConvTagsStr(e.target.value)}
                        placeholder={t('tags_example_placeholder', 'backend, api, bugfix, urgent')}
                        className="w-full px-3 py-2 rounded-xl text-xs focus:outline-none transition-colors font-mono"
                        style={{
                          backgroundColor: 'var(--input-bg)',
                          border: '1px solid var(--border)',
                          color: 'var(--text)',
                        }}
                      />
                    </div>

                    {/* Toggles */}
                    <div className="pt-2 flex items-center gap-6 flex-wrap">
                      <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={convPinned}
                          onChange={(e) => setConvPinned(e.target.checked)}
                          className="rounded border text-sky-500 focus:ring-sky-500"
                        />
                        <span className="font-medium" style={{ color: 'var(--text)' }}>
                          {t("pin_session_top", "📌 Pin session to top of list")}
                        </span>
                      </label>

                      <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={convArchived}
                          onChange={(e) => setConvArchived(e.target.checked)}
                          className="rounded border text-purple-500 focus:ring-purple-500"
                        />
                        <span className="font-medium" style={{ color: 'var(--text)' }}>
                          {t('archive_session', '📦 Archiver la session')}
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Export / Import Section */}
                  <div
                    className="p-4 sm:p-5 rounded-2xl border space-y-3.5 shadow-xs"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--strong)' }}>
                        {t("export_portability", "Export & Portability")}
                      </h4>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                        {t("download_transcript_desc", "Download readable transcript in Markdown or full JSON for archiving or sharing.")}
                      </p>
                    </div>

                    {/* Hidden JSON file input */}
                    <input
                      ref={convFileInputRef}
                      type="file"
                      accept=".json"
                      onChange={handleImportFileSelected}
                      className="hidden"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleExportConv('markdown')}
                        disabled={convExporting}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 shadow-xs hover:border-sky-500/50"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <FileText className="w-4 h-4 text-sky-500 shrink-0" />
                        <div>
                          <span className="font-bold text-xs block" style={{ color: 'var(--strong)' }}>
                            {t('export_markdown', 'Export Markdown (.md)')}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                            {t("formatted_readable_transcript", "Readable & formatted transcript")}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExportConv('html')}
                        disabled={convExporting}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 shadow-xs hover:border-amber-500/50"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <Globe className="w-4 h-4 text-amber-500 shrink-0" />
                        <div>
                          <span className="font-bold text-xs block" style={{ color: 'var(--strong)' }}>
                            {t('export_web_html', 'Export Web (.html)')}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                            {t('export_html_desc', 'Rendu visuel autonome')}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExportConv('json')}
                        disabled={convExporting}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 shadow-xs hover:border-emerald-500/50"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <Download className="w-4 h-4 text-emerald-500 shrink-0" />
                        <div>
                          <span className="font-bold text-xs block" style={{ color: 'var(--strong)' }}>
                            {t('export_json', 'Export JSON (.json)')}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                            {t("complete_data_metas", "Complete data & metadata")}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => convFileInputRef.current?.click()}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 shadow-xs hover:border-purple-500/50"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: 'var(--border)',
                        }}
                      >
                        <Upload className="w-4 h-4 text-purple-500 shrink-0" />
                        <div>
                          <span className="font-bold text-xs block" style={{ color: 'var(--strong)' }}>
                            {t('import_json', 'Importer JSON (.json)')}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                            {t('import_json_desc', 'Format JSON Antigravity')}
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Danger Zone */}
                  <div
                    className="p-4 sm:p-5 rounded-2xl border space-y-3 shadow-xs border-rose-500/20"
                    style={{
                      backgroundColor: 'rgba(244, 63, 94, 0.03)',
                      borderColor: 'rgba(244, 63, 94, 0.25)',
                    }}
                  >
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-rose-500">
                        {t('danger_zone', 'Zone de Danger')}
                      </h4>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                        {t("irreversible_actions", "Irreversible actions on selected conversation.")}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={handleClearChatHistory}
                        className="px-3.5 py-2 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('clear_message_history', "Effacer l'historique des messages")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDeleteActiveConv}
                        className="px-3.5 py-2 rounded-xl text-xs font-medium bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500 hover:text-white transition-all cursor-pointer flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t("delete_session_permanently", "Permanently delete session")}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'models' && (
            <div className="space-y-6">
              {/* Models List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                    {t("ai_model", "Artificial Intelligence Model")}
                  </label>
                  <span className="text-[10px]" style={{ color: 'var(--muted)' }}>{t("select_default_model_family", "Select default model family")}</span>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  {models.map((m) => {
                    const isSelected = selectedModelId === m.id;
                    const meta = MODEL_DESCRIPTIONS[m.id] || {
                      desc: t('default_model_desc', 'Model supported by Antigravity CLI.'),
                      badge: t('standard', 'Standard'),
                      iconColor: 'text-sky-500 bg-sky-500/10 border-sky-500/30'
                    };

                    return (
                      <div
                        key={m.id}
                        onClick={() => handleSelectModel(m.id)}
                        className="p-3.5 rounded-2xl border transition-all flex items-start justify-between cursor-pointer shadow-xs hover:border-sky-500/40"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                          boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center border shrink-0 mt-0.5 ${meta.iconColor}`}>
                            <Cpu className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs" style={{ color: 'var(--strong)' }}>{m.name}</span>
                              <span className={`text-[9px] px-1.5 py-0.2 rounded border font-mono font-bold ${meta.iconColor}`}>
                                {meta.badgeKey ? t(meta.badgeKey, meta.badge) : meta.badge}
                              </span>
                            </div>
                            <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--muted)' }}>
                              {meta.descKey ? t(meta.descKey, meta.desc) : meta.desc}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isSelected && (
                            <div className="w-5 h-5 rounded-full bg-sky-500 flex items-center justify-center text-white">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Effort & Mode settings */}
              {supportedEfforts.length > 0 && (
                <div
                  className="p-4 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="font-semibold" style={{ color: 'var(--strong)' }}>{t('reasoning_effort_level', "Niveau d'Effort de Raisonnement")}</span>
                      <p className="text-[10px]" style={{ color: 'var(--muted)' }}>{t("thinking_depth_allocated", "Thinking depth allocated to selected model")}</p>
                    </div>
                    <div
                      className="flex items-center gap-1.5 p-1 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      {supportedEfforts.map((eff) => (
                        <button
                          key={eff}
                          type="button"
                          onClick={() => setSelectedEffort(eff as any)}
                          className="px-3 py-1 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer"
                          style={{
                            backgroundColor: selectedEffort === eff ? 'var(--accent)' : 'transparent',
                            color: selectedEffort === eff ? '#FFFFFF' : 'var(--muted)',
                          }}
                        >
                          {eff.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Eco Mode Token Optimization Settings */}
              <div
                className="p-4 rounded-2xl border space-y-3 shadow-xs"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                      <Leaf className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-xs block" style={{ color: 'var(--strong)' }}>
                        {t('eco_mode_setting_title', 'Mode Éco par défaut')}
                      </span>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--muted)' }}>
                        {t('eco_mode_setting_desc', 'Applique automatiquement les consignes de sobriété de tokens et un effort minimal pour préserver vos quotas.')}
                      </p>
                    </div>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                    <input
                      type="checkbox"
                      checked={Boolean(settings.ecoMode)}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setSettings((prev) => ({ ...prev, ecoMode: next }));
                        saveSettings({ ...settings, ecoMode: next }).catch((err) => {
                          console.error("Failed to save ecoMode setting:", err);
                        });
                        try {
                          localStorage.setItem('antigravity_eco_mode', String(next));
                        } catch {}
                        showToast(next ? t('eco_mode_activated', '🍃 Mode Éco activé...') : t('eco_mode_deactivated', '⚡ Mode Éco désactivé...'), next ? 'success' : 'info');
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                  </label>
                </div>
              </div>

              {/* Context Budget Manager Settings */}
              <div
                className="p-4 rounded-2xl border space-y-4 shadow-xs"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0 mt-0.5">
                      <Gauge className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-semibold text-xs block" style={{ color: 'var(--strong)' }}>
                        {t('context_budget_title', 'Gestionnaire de Budget de Contexte (Parité IDE)')}
                      </span>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--muted)' }}>
                        {t('context_budget_desc', "Plafonne les tokens d'entrée réingérés à chaque tour pour éliminer l'explosion quadratique du contexte et préserver vos quotas.")}
                      </p>
                    </div>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                    <input
                      type="checkbox"
                      checked={settings.autoCompactContext ?? true}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setSettings((prev) => ({ ...prev, autoCompactContext: next }));
                        saveSettings({ ...settings, autoCompactContext: next }).catch((err) => {
                          console.error("Failed to save autoCompactContext setting:", err);
                        });
                        showToast(next ? t('auto_compact_enabled', 'Compactage de contexte actif') : t('auto_compact_disabled', 'Compactage automatique désactivé'), 'info');
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-500"></div>
                  </label>
                </div>

                {/* Preset Token Ceilings */}
                <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium" style={{ color: 'var(--strong)' }}>
                      {t('token_budget_ceiling', "Plafond de Tokens d'Entrée par Tour")}
                    </span>
                    <span className="text-[11px] font-mono font-bold text-sky-400">
                      {(settings.contextBudgetTokens ?? 35000).toLocaleString()} tokens
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { val: 20000, label: '20k', sub: 'Éco' },
                      { val: 35000, label: '35k', sub: 'Recommandé' },
                      { val: 60000, label: '60k', sub: 'Confort' },
                      { val: 100000, label: '100k', sub: 'Étendu' },
                    ].map((opt) => {
                      const isSel = (settings.contextBudgetTokens ?? 35000) === opt.val;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => {
                            setSettings((prev) => ({ ...prev, contextBudgetTokens: opt.val }));
                            saveSettings({ ...settings, contextBudgetTokens: opt.val }).catch(console.error);
                            showToast(t('context_ceiling_defined', 'Plafond de contexte défini à {0} tokens', opt.label), 'info');
                          }}
                          className={`p-2 rounded-xl text-center border transition-all cursor-pointer ${
                            isSel ? 'border-sky-500/80 bg-sky-500/15 text-sky-400 font-semibold' : 'hover:border-sky-500/30 text-xs'
                          }`}
                          style={{
                            backgroundColor: isSel ? undefined : 'var(--surface-subtle)',
                            borderColor: isSel ? undefined : 'var(--border)',
                          }}
                        >
                          <div className="font-mono font-bold text-xs">{opt.label}</div>
                          <div className="text-[10px] opacity-70">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Preserved Turns */}
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="text-[11px] font-medium block" style={{ color: 'var(--strong)' }}>
                      {t('preserved_turns_label', 'Tours récents préservés intégraux')}
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                      {t('preserved_turns_desc', "Les N derniers tours restent 100% intacts (sans compactage).")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 p-1 rounded-xl border" style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}>
                    {[1, 2, 3].map((n) => {
                      const isSel = (settings.preserveLastNTurns ?? 2) === n;
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => {
                            setSettings((prev) => ({ ...prev, preserveLastNTurns: n }));
                            saveSettings({ ...settings, preserveLastNTurns: n }).catch(console.error);
                          }}
                          className="px-2.5 py-0.5 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer"
                          style={{
                            backgroundColor: isSel ? 'var(--accent)' : 'transparent',
                            color: isSel ? '#FFFFFF' : 'var(--muted)',
                          }}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'permissions' && (
            <div className="space-y-6">
              {/* 1-Click Profiles */}
              <div className="space-y-2.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  {t('quick_profiles_1click', 'Profils Rapides en 1 Clic')}
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => applyProfile('full')}
                    className="p-3 rounded-2xl border text-left transition-all cursor-pointer group shadow-xs hover:border-sky-500/50"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Unlock className="w-3.5 h-3.5 text-sky-500" />
                      <span className="font-semibold text-xs" style={{ color: 'var(--strong)' }}>{t("full_developer", "Full Developer")}</span>
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--muted)' }}>{t("full_developer_desc", "Full access: commands, read & write everywhere")}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => applyProfile('standard')}
                    className="p-3 rounded-2xl border text-left transition-all cursor-pointer group shadow-xs hover:border-emerald-500/50"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Shield className="w-3.5 h-3.5 text-emerald-500" />
                      <span className="font-semibold text-xs" style={{ color: 'var(--strong)' }}>{t("standard_workspace", "Standard Workspace")}</span>
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--muted)' }}>{t("standard_workspace_desc", "Common commands and write in workspaces")}</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => applyProfile('strict')}
                    className="p-3 rounded-2xl border text-left transition-all cursor-pointer group shadow-xs hover:border-amber-500/50"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Lock className="w-3.5 h-3.5 text-amber-500" />
                      <span className="font-semibold text-xs" style={{ color: 'var(--strong)' }}>{t("strict_read_only", "Strict (Read Only)")}</span>
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--muted)' }}>{t('strict_read_only_desc', 'Aucune commande terminal, analyse & lecture seule')}</p>
                  </button>
                </div>
              </div>

              {/* Direct Toggles */}
              <div className="space-y-2.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  {t("direct_accesses", "Direct Accesses")}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { label: t('perm_shell_commands', 'Commandes Shell (command(*))'), rule: 'command(*)', desc: t('perm_shell_commands_desc', 'Autoriser l\'agent à exécuter des scripts et commandes') },
                    { label: t('perm_write_files', 'Écriture Fichiers (write_file(/))'), rule: 'write_file(/)', desc: t("write_files_desc", "Allow modification and creation of files") },
                    { label: t('perm_read_files', 'Lecture Fichiers (read_file(/))'), rule: 'read_file(/)', desc: t("read_files_desc", "Allow reading code and logs") },
                    { label: t('perm_network_requests', 'Requêtes Réseau (read_url(*))'), rule: 'read_url(*)', desc: t('perm_network_requests_desc', 'Autoriser l\'inspection web et URLs') },
                  ].map((item) => {
                    const active = allowRules.includes(item.rule);
                    return (
                      <div
                        key={item.rule}
                        onClick={() => toggleDirectRule(item.rule)}
                        className="p-3 rounded-xl border flex items-center justify-between cursor-pointer transition-all shadow-xs"
                        style={{
                          backgroundColor: active ? 'var(--accent-bg)' : 'var(--surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        <div className="pr-2">
                          <span className="text-xs font-semibold block" style={{ color: active ? 'var(--accent)' : 'var(--strong)' }}>
                            {item.label}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--muted)' }}>{item.desc}</span>
                        </div>
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                            active ? 'bg-emerald-500 border-emerald-400 text-white' : 'border-slate-300 dark:border-slate-700'
                          }`}
                          style={{
                            backgroundColor: active ? '#10B981' : 'var(--surface-subtle)',
                          }}
                        >
                          {active && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Granular Rules Manager */}
              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <span className="font-semibold block text-xs" style={{ color: 'var(--strong)' }}>
                  {t("active_allowed_rules", "Active Allowed Rules ({0})").replace("{0}", String(allowRules.length))}
                </span>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                  {allowRules.map((r) => (
                    <span
                      key={r}
                      className="font-mono text-[11px] border px-2.5 py-1 rounded-lg flex items-center gap-2 shadow-xs"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    >
                      <span>{r}</span>
                      <button
                        type="button"
                        onClick={() => removeRule(r)}
                        className="hover:text-rose-500 cursor-pointer transition-colors"
                        style={{ color: 'var(--muted)' }}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>

                {/* Add rule input */}
                <div className="pt-2 flex items-center gap-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  <select
                    value={newRuleType}
                    onChange={(e) => setNewRuleType(e.target.value)}
                    className="border rounded-lg px-2.5 py-1.5 text-xs font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--input-bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <option value="command">command</option>
                    <option value="write_file">write_file</option>
                    <option value="read_file">read_file</option>
                    <option value="read_url">read_url</option>
                  </select>

                  <input
                    type="text"
                    value={newRuleValue}
                    onChange={(e) => setNewRuleValue(e.target.value)}
                    placeholder={t('rule_path_placeholder', '* ou chemin')}
                    className="flex-1 border rounded-lg px-3 py-1.5 text-xs font-mono outline-none"
                    style={{
                      backgroundColor: 'var(--input-bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  />

                  <button
                    type="button"
                    onClick={addCustomRule}
                    className="py-1.5 px-3 rounded-lg font-semibold text-xs flex items-center gap-1.5 cursor-pointer border hover:bg-black/5 dark:hover:bg-white/5"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('add', 'Ajouter')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="space-y-6 animate-fadeIn">
              {/* Header explanation */}
              <div
                className="p-4 rounded-2xl border flex items-start gap-3.5"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)'
                }}
              >
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <FolderTree className="w-4 h-4 text-amber-500" />
                </div>
                <div>
                  <h4 className="text-xs font-bold" style={{ color: 'var(--strong)' }}>
                    {t('file_manager_settings_title', 'Configuration du Gestionnaire de Fichiers')}
                  </h4>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                    {t('file_manager_settings_desc', 'Définissez la taille limite des imports, les extensions acceptées ou filtrées, et les règles d\'exploration de vos workspaces.')}
                  </p>
                </div>
              </div>

              {/* Section 1: Upload Limit */}
              <div
                className="p-4 rounded-2xl border space-y-3.5"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)'
                }}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h5 className="text-xs font-semibold" style={{ color: 'var(--strong)' }}>
                      {t('max_upload_size_title', 'Taille maximale par fichier téléversé')}
                    </h5>
                    <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      {t('max_upload_size_desc', 'Limite le poids unitaire des fichiers importés par glisser-déposer ou sélection locale (en Mégaoctets).')}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold px-2.5 py-1 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
                    <span>{settings.fileManagerMaxUploadSizeMB ?? 50}</span>
                    <span className="text-[10px] opacity-75">MB</span>
                  </div>
                </div>

                {/* Presets and manual input */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {[10, 25, 50, 100, 250, 500].map((mb) => {
                    const isSel = (settings.fileManagerMaxUploadSizeMB ?? 50) === mb;
                    return (
                      <button
                        key={mb}
                        type="button"
                        onClick={() => {
                          const next = { ...settings, fileManagerMaxUploadSizeMB: mb };
                          setSettings(next);
                          saveSettings(next).catch(console.error);
                          showToast(t('max_size_updated', 'Taille maximale définie à {0} Mo', mb), 'info');
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono font-medium border transition-all cursor-pointer ${
                          isSel
                            ? 'bg-amber-500/20 text-amber-500 border-amber-500/50 shadow-xs'
                            : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-400'
                        }`}
                        style={{
                          backgroundColor: isSel ? undefined : 'var(--surface)',
                          borderColor: isSel ? undefined : 'var(--border)',
                        }}
                      >
                        {mb} Mo
                      </button>
                    );
                  })}
                  <div className="flex items-center gap-1.5 ml-auto">
                    <span className="text-[11px]" style={{ color: 'var(--muted)' }}>{t('custom', 'Personnalisé')} :</span>
                    <input
                      type="number"
                      min={1}
                      max={2048}
                      value={settings.fileManagerMaxUploadSizeMB ?? 50}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(2048, parseInt(e.target.value, 10) || 50));
                        const next = { ...settings, fileManagerMaxUploadSizeMB: val };
                        setSettings(next);
                        saveSettings(next).catch(console.error);
                      }}
                      className="w-20 px-2 py-1 rounded-xl text-xs font-mono text-center border outline-none"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)'
                      }}
                    />
                    <span className="text-xs font-mono" style={{ color: 'var(--muted)' }}>Mo</span>
                  </div>
                </div>
              </div>

              {/* Section 2: Allowed File Extensions */}
              <div
                className="p-4 rounded-2xl border space-y-3.5"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)'
                }}
              >
                <div>
                  <h5 className="text-xs font-semibold" style={{ color: 'var(--strong)' }}>
                    {t('allowed_extensions_title', 'Types de fichiers acceptés (Liste blanche)')}
                  </h5>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                    {t('allowed_extensions_desc', 'Extensions autorisées lors du téléversement (séparées par une virgule). Laissez vide ou mettez « * » pour accepter toutes les extensions sans restriction.')}
                  </p>
                </div>

                <input
                  type="text"
                  placeholder={t('allowed_extensions_placeholder', '.ts, .tsx, .js, .py, .md, .txt, .json, .png, .jpg (ou vide pour tout accepter)')}
                  value={settings.fileManagerAllowedExtensions ?? ''}
                  onChange={(e) => {
                    const next = { ...settings, fileManagerAllowedExtensions: e.target.value };
                    setSettings(next);
                    saveSettings(next).catch(console.error);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono border focus:outline-none focus:border-amber-500 transition-colors"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)'
                  }}
                />

                {/* 1-click Quick Profiles for Allowed */}
                <div className="space-y-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wider block" style={{ color: 'var(--muted)' }}>
                    {t('quick_extension_presets', 'Préréglages d\'extensions rapides :')}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '💻 Code & Web', value: '.ts, .tsx, .js, .jsx, .py, .html, .css, .json, .md, .yaml, .yml' },
                      { label: '🖼️ Médias & Images', value: '.png, .jpg, .jpeg, .gif, .svg, .webp, .ico, .bmp, .avif' },
                      { label: '📄 Documents', value: '.md, .txt, .pdf, .docx, .xlsx, .csv, .json' },
                      { label: '🌐 Tout autoriser (*)', value: '*' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          const next = { ...settings, fileManagerAllowedExtensions: preset.value };
                          setSettings(next);
                          saveSettings(next).catch(console.error);
                          showToast(t('preset_applied', 'Préréglage appliqué : {0}', preset.label), 'info');
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-sans border transition-colors hover:border-amber-500/50 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)'
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section 3: Blocked File Extensions */}
              <div
                className="p-4 rounded-2xl border space-y-3.5"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)'
                }}
              >
                <div>
                  <h5 className="text-xs font-semibold flex items-center gap-1.5 text-rose-500">
                    <Shield className="w-3.5 h-3.5" />
                    <span>{t('blocked_extensions_title', 'Extensions interdites (Liste noire de sécurité)')}</span>
                  </h5>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted)' }}>
                    {t('blocked_extensions_desc', 'Extensions automatiquement rejetées lors des imports (fichiers exécutables, scripts systèmes potentiellement risqués).')}
                  </p>
                </div>

                <input
                  type="text"
                  placeholder=".exe, .bat, .cmd, .sh, .msi, .com, .vbs"
                  value={settings.fileManagerBlockedExtensions ?? '.exe,.bat,.cmd,.sh,.msi'}
                  onChange={(e) => {
                    const next = { ...settings, fileManagerBlockedExtensions: e.target.value };
                    setSettings(next);
                    saveSettings(next).catch(console.error);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono border focus:outline-none focus:border-rose-500 transition-colors"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)'
                  }}
                />

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: '🛡️ Exécutables standards (.exe, .bat, .cmd, .sh, .msi)', value: '.exe, .bat, .cmd, .sh, .msi' },
                    { label: '⚡ Scripts avancés (.exe, .bat, .cmd, .sh, .msi, .vbs, .ps1, .com)', value: '.exe, .bat, .cmd, .sh, .msi, .vbs, .ps1, .com' },
                    { label: '🧹 Aucun blocage', value: '' },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        const next = { ...settings, fileManagerBlockedExtensions: p.value };
                        setSettings(next);
                        saveSettings(next).catch(console.error);
                        showToast(t('blacklist_updated', 'Liste noire mise à jour'), 'info');
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-sans border transition-colors hover:border-rose-500/50 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)'
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Section 4: Tree & Navigation Options */}
              <div
                className="p-4 rounded-2xl border space-y-4"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)'
                }}
              >
                {/* Show Hidden Files Toggle */}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5 max-w-[80%]">
                    <h5 className="text-xs font-semibold" style={{ color: 'var(--strong)' }}>
                      {t('show_hidden_files_title', 'Afficher les fichiers et dossiers cachés')}
                    </h5>
                    <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      {t('show_hidden_files_desc', 'Affiche les éléments commençant par un point (ex: .env, .github, .eslintrc).')}
                    </p>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer select-none shrink-0">
                    <input
                      type="checkbox"
                      checked={settings.fileManagerShowHiddenFiles ?? true}
                      onChange={(e) => {
                        const next = e.target.checked;
                        const nextSettings = { ...settings, fileManagerShowHiddenFiles: next };
                        setSettings(nextSettings);
                        saveSettings(nextSettings).catch(console.error);
                        showToast(next ? t('hidden_files_shown', 'Fichiers cachés visibles') : t('hidden_files_hidden', 'Fichiers cachés masqués'), 'info');
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
                  </label>
                </div>

                <div className="h-px bg-slate-200 dark:bg-slate-800" />

                {/* Max Tree Depth Selector */}
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <h5 className="text-xs font-semibold" style={{ color: 'var(--strong)' }}>
                      {t('max_tree_depth_title', 'Profondeur maximale du scan d\'arborescence')}
                    </h5>
                    <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      {t('max_tree_depth_desc', 'Limite la récursion automatique de l\'explorateur pour optimiser le temps de chargement.')}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 p-1 rounded-xl border" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                    {[2, 4, 6, 8].map((depth) => {
                      const isSel = (settings.fileManagerMaxTreeDepth ?? 6) === depth;
                      return (
                        <button
                          key={depth}
                          type="button"
                          onClick={() => {
                            const next = { ...settings, fileManagerMaxTreeDepth: depth };
                            setSettings(next);
                            saveSettings(next).catch(console.error);
                            showToast(t('depth_updated', 'Profondeur fixée à {0} niveaux', depth), 'info');
                          }}
                          className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${
                            isSel ? 'bg-amber-500 text-white font-bold' : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {depth}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'memory' && (
            <ContinuousMemoryStudio />
          )}

          {activeTab === 'skills' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--strong)' }}>
                    {t("installed_skills", "Installed Skills & Ecosystem")}
                  </h3>
                  <p className="text-[10px]" style={{ color: 'var(--muted)' }}>{t("modular_capabilities_desc", "Modular capabilities discovered automatically by Antigravity with auto-curator")}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCuratorSweep}
                    disabled={curatorSweeping}
                    className="py-1 px-2.5 rounded-lg text-[10px] font-medium flex items-center gap-1.5 cursor-pointer border transition-colors disabled:opacity-50 hover:bg-black/5 dark:hover:bg-white/5"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                    title={t('curator_sweep_tooltip', 'Archive automatiquement les compétences non utilisées depuis plus de 30 jours')}
                  >
                    <Sparkles className={`w-3 h-3 text-amber-500 ${curatorSweeping ? 'animate-spin' : ''}`} />
                    <span>{curatorSweeping ? t('sweeping', 'Nettoyage...') : t('curator_sweep_btn', 'Curator Sweep')}</span>
                  </button>
                  <span className="text-[10px] font-mono bg-indigo-500/10 text-indigo-500 border border-indigo-500/30 px-2 py-0.5 rounded-full">
                    {t('skills_available_count', '{0} skills disponibles').replace('{0}', String(skills.length))}
                  </span>
                </div>
              </div>

              {selectedSkill ? (
                <div
                  className="space-y-3 p-4 rounded-2xl border"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-indigo-500" />
                      <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>{selectedSkill.name}</span>
                      <span
                        className="text-[9px] px-1.5 py-0.2 rounded font-mono border"
                        style={{
                          backgroundColor: 'var(--surface-subtle)',
                          borderColor: 'var(--border)',
                          color: 'var(--muted)',
                        }}
                      >
                        {selectedSkill.type}
                      </span>
                    </div>
                    <button
                      onClick={() => setSelectedSkill(null)}
                      className="text-xs cursor-pointer hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      {t("back_to_list", "← Back to list")}
                    </button>
                  </div>
                  <pre
                    className="p-4 rounded-xl text-[11px] font-mono max-h-[350px] overflow-y-auto whitespace-pre-wrap border"
                    style={{
                      backgroundColor: 'var(--code-bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--code-text)',
                    }}
                  >
                    {selectedSkill.content}
                  </pre>
                </div>
              ) : skillsLoading ? (
                <div className="p-8 text-center text-xs" style={{ color: 'var(--muted)' }}>
                  {t("loading_installed_skills", "Loading installed skills...")}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5">
                  {skills.map((skill) => (
                    <div
                      key={skill.id}
                      onClick={() => viewSkillDetail(skill)}
                      className="p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start justify-between group shadow-xs hover:border-sky-500/50"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-500 shrink-0 mt-0.5">
                          <Boxes className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-xs" style={{ color: 'var(--strong)' }}>{skill.name}</span>
                            <span
                              className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${
                                skill.type === 'builtin'
                                  ? 'bg-sky-500/15 text-sky-500 border border-sky-500/30'
                                  : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                              }`}
                            >
                              {skill.type === 'builtin' ? t('builtin', 'Built-in') : t('user_config', 'User Config')}
                            </span>
                            {skill.pinned && (
                              <span className="text-[9px] bg-amber-500/15 text-amber-500 border border-amber-500/30 px-1 py-0.2 rounded font-mono flex items-center gap-0.5">
                                <Pin className="w-2.5 h-2.5" /> {t('pinned', 'Épinglée')}
                              </span>
                            )}
                            {skill.status && (
                              <span className={`text-[9px] px-1 py-0.2 rounded font-mono border ${
                                skill.status === 'active'
                                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                                  : skill.status === 'stale'
                                  ? 'bg-amber-500/10 text-amber-500 border-amber-500/30'
                                  : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30'
                              }`}>
                                {skill.status}
                              </span>
                            )}
                            {skill.use_count !== undefined && (
                              <span className="text-[9px] text-zinc-400 font-mono">
                                • {skill.use_count}x
                              </span>
                            )}
                            {skill.has_scripts && (
                              <span className="text-[9px] bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 px-1 py-0.2 rounded font-mono">
                                {t('scripts', 'Scripts')}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--muted)' }}>{skill.description}</p>
                          <p className="text-[10px] font-mono mt-1" style={{ color: 'var(--muted)' }}>{skill.path}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => handleToggleSkillPin(skill.id, !!skill.pinned, e)}
                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                            skill.pinned
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                              : 'bg-transparent border-transparent hover:border-zinc-500/20 text-zinc-400 hover:text-zinc-200'
                          }`}
                          title={skill.pinned ? t('pinned_protected', 'Épinglée (protégée du curateur)') : t('click_to_pin', 'Épingler pour protéger')}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[10px] group-hover:text-indigo-500 transition-colors flex items-center gap-1" style={{ color: 'var(--muted)' }}>
                          <span>{t('view_doc', 'Voir doc')}</span>
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--strong)' }}>
                  {t("security_access_password", "Security & Access Password")}
                </h3>
                <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                  {t("protect_cockpit_desc", "Protect access to Antigravity web cockpit to secure your server")}
                </p>
              </div>

              <div
                className="p-4 rounded-2xl border space-y-4"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex items-center gap-3 text-xs text-emerald-500 bg-emerald-500/10 border border-emerald-500/30 p-3 rounded-xl">
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                  <div>
                    <span className="font-semibold block" style={{ color: 'var(--strong)' }}>{t('active_protection', 'Protection Active')}</span>
                    <span className="text-[11px]" style={{ color: 'var(--muted)' }}>{t("auth_enabled_info", "Password and HMAC signature authentication is enabled.")}</span>
                  </div>
                </div>

                <form onSubmit={handlePasswordChange} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted)' }}>
                      {t('current_password', 'Mot de passe actuel')}
                    </label>
                    <input
                      type="password"
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      placeholder={t("current_password_placeholder", "Current password (default: antigravity2026")}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-mono focus:outline-none"
                      style={{
                        backgroundColor: 'var(--input-bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted)' }}>
                      {t('new_password', 'Nouveau mot de passe')}
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={t('new_password_placeholder', 'Saisissez un nouveau mot de passe fort')}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-mono focus:outline-none"
                      style={{
                        backgroundColor: 'var(--input-bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--muted)' }}>
                      {t("confirm_new_password", "Confirm new password")}
                    </label>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t('confirm_new_password_placeholder', 'Confirmez le nouveau mot de passe')}
                      className="w-full px-3 py-2 border rounded-xl text-xs font-mono focus:outline-none"
                      style={{
                        backgroundColor: 'var(--input-bg)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    />
                  </div>

                  {pwdError && (
                    <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 p-2.5 rounded-xl">
                      {pwdError}
                    </div>
                  )}

                  {pwdSuccess && (
                    <div className="text-xs text-emerald-500 bg-emerald-500/10 border border-emerald-500/30 p-2.5 rounded-xl flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>{t("password_updated_success", "Password updated successfully! Your sessions have been renewed.")}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={pwdLoading || !oldPassword || !newPassword}
                    className="py-2 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-medium text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50 transition-all shadow-xs"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{pwdLoading ? t('updating_ellipsis', 'Mise à jour...') : t('update_password', 'Mettre à jour le mot de passe')}</span>
                  </button>
                </form>

                {/* System Information Card */}
                <div
                  className="mt-6 p-4 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    borderColor: 'var(--border2)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-sky-500" />
                    <span className="font-semibold text-xs" style={{ color: 'var(--strong)' }}>
                      {t("system_environment_info", "System Information & Environment")}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono">
                    <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <span className="block text-[10px] uppercase font-bold" style={{ color: 'var(--muted)' }}>{t('application', 'Application')}</span>
                      <span className="font-semibold" style={{ color: 'var(--strong)' }}>Antigravity WebUI v2.0</span>
                    </div>

                    <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <span className="block text-[10px] uppercase font-bold" style={{ color: 'var(--muted)' }}>{t('server_and_api', 'Serveur & API')}</span>
                      <span className="font-semibold" style={{ color: 'var(--strong)' }}>FastAPI + Uvicorn (Port 8000)</span>
                    </div>

                    <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <span className="block text-[10px] uppercase font-bold" style={{ color: 'var(--muted)' }}>{t('agent_engine', "Moteur d'Agent")}</span>
                      <span className="font-semibold" style={{ color: 'var(--strong)' }}>Google Antigravity CLI (agy)</span>
                    </div>

                    <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
                      <span className="block text-[10px] uppercase font-bold" style={{ color: 'var(--muted)' }}>{t("real_time", "Real Time")}</span>
                      <span className="font-semibold text-emerald-500">WebSocket + Heartbeat 5s</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: APPEARANCE & THEMES (HERMES SYSTEM) */}
          {activeTab === 'appearance' && (
            <div className="p-6 space-y-6">
              {/* Section 1: Mode Thème */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                  <Palette className="w-4 h-4 text-amber-500" />
                  <span>{t("display_mode_theme", "Display Mode (Theme)")}</span>
                </h3>
                <p className="text-[11px] mb-3" style={{ color: 'var(--muted)' }}>
                  {t("display_mode_desc", "Determines background, surfaces, and contrast. System mode matches your OS settings.")}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {AVAILABLE_THEMES.map((th) => {
                    const isSelected = currentTheme === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => {
                          setCurrentTheme(th.id);
                          applyAppearance(th.id, currentSkin);
                        }}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between shadow-xs"
                        style={{
                          backgroundColor: isSelected ? 'var(--accent-bg)' : 'var(--surface)',
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                          boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
                        }}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>{th.nameKey ? t(th.nameKey, th.name) : th.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
                        </div>
                        <p className="text-[10px] leading-snug" style={{ color: 'var(--muted)' }}>{th.descKey ? t(th.descKey, th.desc) : th.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Nuances & Accents */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                  <Boxes className="w-4 h-4 text-sky-500" />
                  <span>{t("visual_accents_skins", "Nuances & Accents Visuels")}</span>
                </h3>
                <p className="text-[11px] mb-3" style={{ color: 'var(--muted)' }}>
                  {t("skins_desc", "Select accent palette and specific surfaces. Combines with light or dark mode selected above.")}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-96 overflow-y-auto pr-1">
                  {AVAILABLE_SKINS.map((sk) => {
                    const isSelected = currentSkin === sk.id;
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() => {
                          setCurrentSkin(sk.id);
                          applyAppearance(currentTheme, sk.id);
                        }}
                        className="p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between shadow-xs"
                        style={{
                          backgroundColor: isSelected ? 'var(--accent-bg)' : 'var(--surface)',
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                          boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
                        }}
                      >
                        <div>
                          {/* Color dots preview */}
                          <div className="flex items-center gap-1.5 mb-2">
                            {sk.colors.map((c, i) => (
                              <span
                                key={i}
                                className="w-2.5 h-2.5 rounded-full shadow-xs border border-black/20"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                          <span className="font-bold text-[11px] block truncate" style={{ color: 'var(--strong)' }}>
                            {sk.nameKey ? t(sk.nameKey, sk.name) : sk.name}
                          </span>
                        </div>
                        <p className="text-[9px] leading-tight mt-1 line-clamp-2" style={{ color: 'var(--muted)' }}>
                          {sk.descKey ? t(sk.descKey, sk.desc) : sk.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 3: Échelle Typographique (Taille du texte S/M/L) */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                  <Type className="w-4 h-4 text-emerald-500" />
                  <span>{t("typography_scale", "Typography Scale (Text Size)")}</span>
                </h3>
                <p className="text-[11px] mb-3" style={{ color: 'var(--muted)' }}>
                  {t("typography_scale_desc", "Adjusts reading density and font size across the interface.")}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: 'small', label: t("compact", "Compact"), size: '13px', desc: t("compact_desc", "Maximum density for dense screens") },
                    { id: 'default', label: t("default_label", "Default"), size: '14.5px', desc: t("default_desc", "Standard balance between reading & space") },
                    { id: 'large', label: t("comfort", "Comfort"), size: '16px', desc: t("comfort_desc", "Spacious and comfortable reading") },
                    { id: 'xlarge', label: t("large_label", "Large"), size: '18px', desc: t("large_desc", "Large format high legibility") },
                  ].map((fs) => {
                    const isSelected = currentFontSize === fs.id;
                    return (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() => {
                          setCurrentFontSize(fs.id as FontSizeOption);
                          setFontSize(fs.id as FontSizeOption);
                        }}
                        className="p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between shadow-xs"
                        style={{
                          backgroundColor: isSelected ? 'var(--accent-bg)' : 'var(--surface)',
                          borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                          boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
                        }}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>{fs.label}</span>
                          <span className="font-mono text-[10px] px-1 rounded border" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>{fs.size}</span>
                        </div>
                        <p className="text-[10px]" style={{ color: 'var(--muted)' }}>{fs.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 4: Raccourci Clavier d'Envoi (Composer) */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                  <Keyboard className="w-4 h-4 text-sky-500" />
                  <span>{t('keyboard_send_shortcut', "Raccourci Clavier d'Envoi (Composer)")}</span>
                </h3>
                <p className="text-[11px] mb-3" style={{ color: 'var(--muted)' }}>
                  {t("shortcut_send_desc", "Configure the key combination to send messages to the agent.")}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSetSendKeyMode('enter')}
                    className="p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between shadow-xs"
                    style={{
                      backgroundColor: sendKeyMode === 'enter' ? 'var(--accent-bg)' : 'var(--surface)',
                      borderColor: sendKeyMode === 'enter' ? 'var(--accent)' : 'var(--border)',
                      boxShadow: sendKeyMode === 'enter' ? '0 0 0 1px var(--accent)' : 'none',
                    }}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>{t('send_key_enter', 'Entrée ↵')}</span>
                      {sendKeyMode === 'enter' && <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                      {t("enter_send_info", "Press Enter to send message, Shift+Enter to insert line break.")}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSetSendKeyMode('ctrlEnter')}
                    className="p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between shadow-xs"
                    style={{
                      backgroundColor: sendKeyMode === 'ctrlEnter' ? 'var(--accent-bg)' : 'var(--surface)',
                      borderColor: sendKeyMode === 'ctrlEnter' ? 'var(--accent)' : 'var(--border)',
                      boxShadow: sendKeyMode === 'ctrlEnter' ? '0 0 0 1px var(--accent)' : 'none',
                    }}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>{t('send_key_ctrl_enter', 'Ctrl / Cmd + Entrée ↵')}</span>
                      {sendKeyMode === 'ctrlEnter' && <Check className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />}
                    </div>
                    <p className="text-[10px]" style={{ color: 'var(--muted)' }}>
                      {t("ctrl_enter_send_info", "Press Enter to insert line break, Ctrl+Enter or Cmd+Enter to send.")}
                    </p>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'languages' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                  <Globe className="w-4 h-4 text-cyan-500" />
                  <span>{t('interface_languages_title', "Langues de l'interface (15 langues disponibles)")}</span>
                </h3>
                <p className="text-[11px] mb-3" style={{ color: 'var(--muted)' }}>
                  {t("language_select_desc", "Select display and text-to-speech language. Entire console is updated instantly.")}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                {SUPPORTED_LANGUAGES.map((item) => {
                  const isSelected = lang === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => setLanguage(item.code)}
                      className="p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between shadow-xs"
                      style={{
                        backgroundColor: isSelected ? 'var(--accent-bg)' : 'var(--surface)',
                        borderColor: isSelected ? 'var(--accent)' : 'var(--border)',
                        boxShadow: isSelected ? '0 0 0 1px var(--accent)' : 'none',
                      }}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl leading-none">{item.flag || '🌐'}</span>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>{item.label}</span>
                            <span
                              className="text-[9px] font-mono px-1.5 py-0.2 rounded border"
                              style={{
                                backgroundColor: 'var(--surface-subtle)',
                                borderColor: 'var(--border)',
                                color: 'var(--muted)',
                              }}
                            >
                              {item.code}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono" style={{ color: 'var(--muted)' }}>
                            {item.speech}
                          </span>
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-cyan-500 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'google' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                  <GoogleIcon className="w-4 h-4" />
                  <span>{t('manage_google_accounts_title', 'Gestion des Comptes Google (Antigravity & Gemini)')}</span>
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                  {t("view_google_accounts_desc", "View active account, switch instantly between saved accounts, or connect a new Google account.")}
                </p>
              </div>

              {/* Status alerts */}
              {googleSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 animate-fadeIn">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{googleSuccess}</span>
                </div>
              )}
              {googleError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2 animate-fadeIn">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{googleError}</span>
                </div>
              )}

              {/* Active Account Card */}
              <div
                className="p-4 rounded-2xl border shadow-sm"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border2)'
                }}
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--muted)' }}>
                  {t('primary_google_account_active', 'Compte Google Principal Actif')}
                </div>

                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 p-2 flex items-center justify-center border shadow-xs">
                      <GoogleIcon className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm" style={{ color: 'var(--strong)' }}>
                          {googleData?.active_account?.email || t('no_account_connected', 'Aucun compte connecté')}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center gap-1">
                          <Check className="w-3 h-3" /> {t("connected", "Connected")}
                        </span>
                      </div>
                      <div className="text-[11px] flex items-center gap-3 mt-1" style={{ color: 'var(--muted)' }}>
                        <span>{t('auth_oauth_pkce', 'Auth : OAuth 2.0 PKCE')}</span>
                        <span>&bull;</span>
                        <span>{t('auto_renewal_active', 'Renouvellement automatique : Actif')}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={loadGoogleAccounts}
                    disabled={googleLoading}
                    className="px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)'
                    }}
                    title={t('refresh_account_info', 'Actualiser les informations du compte')}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${googleLoading ? 'animate-spin' : ''}`} />
                    <span>{t('refresh', 'Actualiser')}</span>
                  </button>
                </div>
              </div>

              {/* Saved Accounts Multi-Switcher */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--strong)' }}>
                    {t("saved_accounts", "Saved accounts ({0})").replace("{0}", String(googleData?.accounts.length || 0))}
                  </h4>
                  <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                    {t("switch_1click_desc", "Switch in 1 click without logging in again")}
                  </span>
                </div>

                <div className="space-y-2">
                  {(!googleData?.accounts || googleData.accounts.length === 0) ? (
                    <div className="p-4 rounded-xl border text-center text-xs" style={{ borderColor: 'var(--border)', color: 'var(--muted)' }}>
                      {t("no_other_saved_accounts", "No other saved accounts.")}
                    </div>
                  ) : (
                    googleData.accounts.map((acc) => {
                      const isActive = acc.is_active;
                      const isSwitching = googleSwitching === acc.email;
                      return (
                        <div
                          key={acc.email}
                          className="p-3 rounded-xl border flex items-center justify-between transition-all"
                          style={{
                            backgroundColor: isActive ? 'var(--surface-subtle)' : 'var(--surface)',
                            borderColor: isActive ? 'var(--accent)' : 'var(--border)',
                            boxShadow: isActive ? '0 0 0 1px var(--accent)' : 'none'
                          }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-white/5 border flex items-center justify-center shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
                              <GoogleIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-xs truncate" style={{ color: 'var(--strong)' }}>
                                  {acc.email}
                                </span>
                                {isActive && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                                    {t('active_caps', 'ACTIF')}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px]" style={{ color: 'var(--muted)' }}>
                                {isActive ? t("active_account_requests", "Account used for Antigravity requests") : t("saved_account_available", "Saved account available")}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {!isActive ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSwitchGoogleAccount(acc.email)}
                                  disabled={isSwitching}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white transition-all shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  {isSwitching ? (
                                    <>
                                      <RefreshCw className="w-3 h-3 animate-spin" />
                                      <span>{t('switching_ellipsis', 'Basculement...')}</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5" />
                                      <span>{t('switch_to_this_account', 'Basculer sur ce compte')}</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGoogleAccount(acc.email)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                  title={t('remove_account_from_list', 'Supprimer ce compte de la liste')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" /> {t('active_account_label', 'Compte actif')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Add / Connect New Google Account */}
              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)'
                }}
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--strong)' }}>
                      {t('connect_new_google_account', 'Connecter un nouveau compte Google')}
                    </h4>
                    <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                      {t("connect_another_gmail_desc", "Link another Gmail or Google Workspace address to access anytime.")}
                    </p>
                  </div>

                  {!googleLoginSession && (
                    <button
                      type="button"
                      onClick={handleStartGoogleLogin}
                      disabled={googleLoading}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white transition-all shadow-md shadow-blue-600/20 cursor-pointer flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{googleLoading ? t("starting", "Starting...") : t("connect_account", "Connect an account")}</span>
                    </button>
                  )}
                </div>

                {/* Interactive OAuth Wizard if login started */}
                {googleLoginSession && (
                  <div
                    className="p-4 rounded-xl border mt-3 space-y-4 animate-fadeIn"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border2)'
                    }}
                  >
                    <div className="flex items-center justify-between pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span className="font-bold text-xs" style={{ color: 'var(--strong)' }}>
                        {t('google_oauth_in_progress', 'Connexion Google OAuth 2.0 en cours')}
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelGoogleLogin}
                        className="text-[11px] text-rose-400 hover:underline cursor-pointer"
                      >
                        {t("cancel_connection", "Cancel connection")}
                      </button>
                    </div>

                    {/* Step 1 */}
                    <div className="space-y-1.5">
                      <div className="font-semibold text-xs flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                        <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-[10px] font-bold">1</span>
                        <span>{t('open_google_auth_page', "Ouvrez la page d'authentification Google :")}</span>
                      </div>
                      <a
                        href={googleLoginSession.authUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs transition-all shadow-md shadow-blue-600/20 cursor-pointer"
                      >
                        <GoogleIcon className="w-4 h-4" />
                        <span>{t("connect_google_window", "Connect with Google (New window)")}</span>
                        <ExternalLink className="w-3.5 h-3.5 ml-1" />
                      </a>
                    </div>

                    {/* Step 2 */}
                    <div className="space-y-1.5">
                      <div className="font-semibold text-xs flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                        <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-[10px] font-bold">2</span>
                        <span>{t("choose_google_account_desc", "Choose your Google account and grant Antigravity access.")}</span>
                      </div>
                      <p className="text-[11px] pl-7" style={{ color: 'var(--muted)' }}>
                        {t("copy_code_url_instruction", "On final page, copy displayed authorization code or complete redirect URL.")}
                      </p>
                    </div>

                    {/* Step 3 */}
                    <form onSubmit={handleSubmitGoogleCode} className="space-y-2.5 pt-1">
                      <div className="font-semibold text-xs flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                        <span className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center text-[10px] font-bold">3</span>
                        <span>{t("paste_code_url_prompt", "Paste code obtained or returned URL:")}</span>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={googleAuthCode}
                          onChange={(e) => setGoogleAuthCode(e.target.value)}
                          placeholder={t('google_code_url_placeholder', 'ex: 4/0AbCdEf... ou https://antigravity.google/oauth-callback?code=...')}
                          className="flex-1 px-3 py-2 rounded-xl border text-xs outline-none font-mono transition-colors"
                          style={{
                            backgroundColor: 'var(--surface-subtle)',
                            borderColor: 'var(--border)',
                            color: 'var(--text)'
                          }}
                        />
                        <button
                          type="submit"
                          disabled={!googleAuthCode.trim() || googleSubmitting}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs transition-all shadow-md shadow-emerald-600/20 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                        >
                          {googleSubmitting ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>{t("verifying", "Verifying...")}</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>{t('validate_activate', 'Valider & Activer')}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>

              {/* Terminal Tip */}
              <div
                className="p-3.5 rounded-xl border flex items-start gap-2.5 text-[11px] leading-relaxed"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--muted)'
                }}
              >
                <Terminal className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-amber-300">{t('cli_tip_title', 'Astuce ligne de commande :')} </span>
                  {t("google_terminal_cmd_desc", "You can also manage Google accounts directly from terminal with command")}{' '}
                  <code className="px-1.5 py-0.5 rounded font-mono bg-black/20 text-amber-200 border border-amber-500/20">
                    antigravity-account
                  </code>
                  {' '}(ex: <code className="font-mono text-amber-200">antigravity-account switch email@gmail.com</code> {t('or', 'ou')} <code className="font-mono text-amber-200">antigravity-account login</code>).
                </div>
              </div>
            </div>
          )}

          {activeTab === 'updates' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider mb-1 flex items-center gap-2" style={{ color: 'var(--strong)' }}>
                    <RefreshCw className="w-4 h-4 text-sky-500" />
                    <span>{t("antigravity_webui_updates", "Antigravity WebUI Updates")}</span>
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--muted)' }}>
                    {t("async_search_deploy_desc", "Asynchronous search and instant deployment of improvements from official GitHub repo.")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => loadUpdateInfo(true)}
                  disabled={checkingUpdate || applyingUpdate}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all border shadow-xs cursor-pointer hover:border-sky-500 shrink-0 disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)'
                  }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin text-sky-500' : ''}`} />
                  <span>{checkingUpdate ? t("verifying", "Verifying...") : t("check_updates", "Check for updates")}</span>
                </button>
              </div>

              {/* Version & Git Status Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div
                  className="p-3.5 rounded-xl border flex flex-col justify-between"
                  style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
                >
                  <span className="text-[10px] uppercase font-mono tracking-wider font-semibold opacity-60">{t('current_version', 'Version Actuelle')}</span>
                  <div className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-base font-bold font-mono text-sky-500">v{systemVersion?.version || '0.2.26'}</span>
                    <span className="text-[10px] font-mono opacity-50">{systemVersion?.tag || 'v0.2.26'}</span>
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-xl border flex flex-col justify-between"
                  style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
                >
                  <span className="text-[10px] uppercase font-mono tracking-wider font-semibold opacity-60">{t('latest_commit', 'Dernier Commit (HEAD)')}</span>
                  <div className="mt-2">
                    <span className="text-xs font-bold font-mono px-2 py-0.5 rounded bg-black/10 dark:bg-white/10 border" style={{ borderColor: 'var(--border)' }}>
                      {systemVersion?.commit || 'local'}
                    </span>
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-xl border flex flex-col justify-between"
                  style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
                >
                  <span className="text-[10px] uppercase font-mono tracking-wider font-semibold opacity-60">{t('active_branch', 'Branche Active')}</span>
                  <div className="mt-2">
                    <span className="text-xs font-bold font-mono text-emerald-500">
                      {systemVersion?.branch || 'main'}
                    </span>
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-xl border flex flex-col justify-between"
                  style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
                >
                  <span className="text-[10px] uppercase font-mono tracking-wider font-semibold opacity-60">{t("update_status", "Update Status")}</span>
                  <div className="mt-2">
                    {checkingUpdate ? (
                      <span className="text-xs font-mono text-sky-400 animate-pulse">{t("verifying", "Verifying...")}</span>
                    ) : updateCheck?.update_available ? (
                      <span className="text-xs font-bold text-amber-500">
                        {t('commits_available', '{0} commit(s) dispo').replace('{0}', String(updateCheck.behind))}
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-emerald-500 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {t("up_to_date", "Up to date")}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Progress Notice if Applying */}
              {applyingUpdate && (
                <div className="p-4 rounded-xl border border-sky-500/30 bg-sky-500/10 text-sky-400 text-xs flex items-center gap-3 animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <div>
                    <div className="font-bold">{t("update_installing", "Update installing...")}</div>
                    <div className="text-[11px] opacity-80">{updateProgressMsg || t("downloading_github_changes", "Downloading changes from GitHub...")}</div>
                  </div>
                </div>
              )}

              {/* Update Available Banner */}
              {updateCheck?.update_available && !applyingUpdate && (
                <div
                  className="p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.08)',
                    borderColor: 'rgba(245, 158, 11, 0.3)'
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-xl bg-amber-500/20 text-amber-500 shrink-0 mt-0.5">
                      <AlertCircle className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-amber-500">
                        {t('new_version_available_github', 'Une nouvelle version est disponible sur GitHub !')}
                      </h4>
                      <p className="text-[11px] text-amber-600 dark:text-amber-400/90 mt-0.5">
                        {t('commits_behind_desc', 'Votre environnement a {0} commit(s) de retard. Vous pouvez mettre à jour et redémarrer la plateforme en 1 clic.').replace('{0}', String(updateCheck.behind))}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleTriggerApplyUpdate}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-amber-500/20 cursor-pointer shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t('install_update', 'Installer la mise à jour')}</span>
                  </button>
                </div>
              )}

              {/* Upstream Commits / Changelog Preview */}
              {updateCheck?.commits && updateCheck.commits.length > 0 && (
                <div
                  className="p-4 rounded-2xl border"
                  style={{ backgroundColor: 'var(--surface-subtle)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--strong)' }}>
                      <FileText className="w-3.5 h-3.5 text-sky-500" />
                      <span>{t('pending_features_fixes', 'Nouveautés et correctifs en attente ({0})').replace('{0}', String(updateCheck.commits.length))}</span>
                    </span>
                    <span className="text-[10px] font-mono opacity-50">origin/main</span>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {updateCheck.commits.map((c) => (
                      <div
                        key={c.sha}
                        className="p-2.5 rounded-xl border flex items-start justify-between gap-3 text-xs transition-colors"
                        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded font-bold bg-sky-500/10 text-sky-500 border border-sky-500/20 shrink-0">
                              {c.sha}
                            </span>
                            <span className="font-medium truncate" style={{ color: 'var(--text)' }}>
                              {c.summary}
                            </span>
                          </div>
                          <div className="text-[10px] mt-1 opacity-50 flex items-center gap-2">
                            <span>{t('author', 'Auteur')} : {c.author}</span>
                            {(() => {
                              if (!c.timestamp) return null;
                              const tsNum = Number(c.timestamp);
                              const dateObj = !isNaN(tsNum) && tsNum > 0
                                ? new Date(tsNum > 1e11 ? tsNum : tsNum * 1000)
                                : new Date(String(c.timestamp));
                              return !isNaN(dateObj.getTime()) ? (
                                <span>• {dateObj.toLocaleString()}</span>
                              ) : null;
                            })()}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Up to date Banner */}
              {updateCheck && !updateCheck.update_available && !checkingUpdate && (
                <div
                  className="p-4 rounded-xl border flex items-center gap-3 text-xs"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.08)',
                    borderColor: 'rgba(16, 185, 129, 0.25)',
                    color: 'var(--text)'
                  }}
                >
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                      {t('up_to_date_title', 'Antigravity WebUI est parfaitement à jour.')}
                    </div>
                    <div className="text-[11px] opacity-70 mt-0.5">
                      {t('all_latest_features_installed', "Tous les derniers correctifs, optimisations et fonctionnalités d'orchestration sont installés.")}
                    </div>
                  </div>
                </div>
              )}

              {/* Architecture info */}
              <div
                className="p-3.5 rounded-xl border flex items-start gap-2.5 text-[11px] leading-relaxed"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--muted)'
                }}
              >
                <Terminal className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-sky-400">{t('sync_update_arch_title', 'Architecture de mise à jour synchronisée :')} </span>
                  {t('sync_update_arch_desc', "Les vérifications s'exécutent de façon asynchrone en arrière-plan sans bloquer l'UI, avec un cache local de 1 heure pour préserver le réseau. La mise à jour effectue un pull sécurisé, recompile le frontend Vite et relance le service applicatif.")}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB: CLÉS D'API EXTERNE                                    */}
          {/* ========================================================= */}
          {activeTab === 'api_keys' && (
            <div className="space-y-6">
              {/* Header Card */}
              <div
                className="p-5 rounded-2xl border"
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.05)',
                  borderColor: 'rgba(16, 185, 129, 0.25)',
                }}
              >
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-500 shrink-0 border border-emerald-500/20">
                    <Code2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                      {t('universal_api_gateway_title', 'Passerelle API Universelle pour Applications Externes')}
                    </h3>
                    <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--muted)' }}>
                      {t('connect_any_app_desc', 'Connectez n\'importe quelle application (Cursor, Continue.dev, LangChain, OpenWebUI, LibreChat, scripts Python/Node.js) à Antigravity en utilisant le protocole standard OpenAI (/v1/chat/completions) ou l\'API Agent native (/api/v1/agent/run).')} (<code className="text-emerald-400">/v1/chat/completions</code> / <code className="text-emerald-400">/api/v1/agent/run</code>)
                    </p>
                  </div>
                </div>
              </div>

              {/* Endpoints & URLs Quick Reference */}
              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="text-xs font-bold flex items-center justify-between" style={{ color: 'var(--strong)' }}>
                  <span>{t('endpoints_title', 'Points de Terminaison (Endpoints)')}</span>
                  <a
                    href="/docs"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-sky-400 hover:underline flex items-center gap-1 font-mono font-medium"
                  >
                    <span>{t('swagger_docs_interactive', 'Documentation Swagger interactive (/docs)')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div
                    className="p-3 rounded-xl border flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold text-emerald-500">{t('base_url_openai_compatible', 'BASE URL COMPATIBLE OPENAI')}</div>
                      <div className="font-mono text-xs truncate mt-0.5" style={{ color: 'var(--text)' }}>
                        {typeof window !== 'undefined' ? `${window.location.origin}/v1` : 'http://localhost:8000/v1'}
                      </div>
                    </div>
                    <button
                      onClick={() => handleCopyText(typeof window !== 'undefined' ? `${window.location.origin}/v1` : 'http://localhost:8000/v1', t('base_url_openai_copy', 'Base URL OpenAI'))}
                      className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 hover:text-slate-100 transition-colors shrink-0"
                      title={t('copy_url', "Copier l'URL")} 
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div
                    className="p-3 rounded-xl border flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold text-sky-500">{t('antigravity_native_agent_api', 'API AGENT NATIF ANTIGRAVITY')}</div>
                      <div className="font-mono text-xs truncate mt-0.5" style={{ color: 'var(--text)' }}>
                        {typeof window !== 'undefined' ? `${window.location.origin}/api/v1/agent/run` : 'http://localhost:8000/api/v1/agent/run'}
                      </div>
                    </div>
                    <button
                      onClick={() => handleCopyText(typeof window !== 'undefined' ? `${window.location.origin}/api/v1/agent/run` : 'http://localhost:8000/api/v1/agent/run', t('agent_url_copy', 'URL Agent'))}
                      className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 hover:text-slate-100 transition-colors shrink-0"
                      title={t('copy_url', "Copier l'URL")} 
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Generate New API Key */}
              <div
                className="p-4 rounded-2xl border"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="text-xs font-bold mb-2.5" style={{ color: 'var(--strong)' }}>
                  {t('generate_new_api_key', "Générer une Nouvelle Clé d'API")}
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    placeholder={t('app_name_placeholder', "Nom de l'application (ex: Cursor, LangChain, Script Python...)")}
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateApiKey();
                    }}
                    className="flex-1 px-3.5 py-2 rounded-xl text-xs border outline-none transition-all"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  />
                  <button
                    onClick={handleCreateApiKey}
                    disabled={creatingApiKey || !newKeyName.trim()}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-emerald-600/20 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{creatingApiKey ? t('generating_ellipsis', 'Génération...') : t('generate_key', 'Générer la clé')}</span>
                  </button>
                </div>
              </div>

              {/* API Keys List */}
              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <div className="text-xs font-bold" style={{ color: 'var(--strong)' }}>
                      {t('active_api_keys_count', "Clés d'API Actives ({0})").replace('{0}', String(apiKeys.length))}
                    </div>
                    {filteredApiKeys.length !== apiKeys.length && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-medium">
                        {filteredApiKeys.length} {t('filtered_count', 'filtrée(s)')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    {filteredApiKeys.length > 0 && (
                      <button
                        onClick={handleSelectAllKeys}
                        className="text-[11px] px-2.5 py-1 rounded-lg border border-slate-700/50 hover:bg-black/5 dark:hover:bg-white/5 text-slate-300 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {filteredApiKeys.length > 0 && filteredApiKeys.every(k => selectedKeyIds.has(k.id)) ? (
                          <>
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{t('deselect_all', 'Tout désélectionner')}</span>
                          </>
                        ) : (
                          <>
                            <Square className="w-3.5 h-3.5 opacity-60" />
                            <span>{t('select_all', 'Tout sélectionner')}</span>
                          </>
                        )}
                      </button>
                    )}
                    <button
                      onClick={loadApiKeys}
                      disabled={loadingApiKeys}
                      className="text-[11px] text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${loadingApiKeys ? 'animate-spin' : ''}`} />
                      <span>{t('refresh', 'Actualiser')}</span>
                    </button>
                  </div>
                </div>

                {/* Search & Filter Bar (shown if keys exist) */}
                {apiKeys.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        type="text"
                        placeholder={t('search_api_keys_placeholder', "Rechercher une clé par nom, token masqué...")}
                        value={keySearch}
                        onChange={(e) => setKeySearch(e.target.value)}
                        className="w-full pl-8 pr-7 py-1.5 rounded-xl text-xs border outline-none transition-all font-mono"
                        style={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                          color: 'var(--text)',
                        }}
                      />
                      {keySearch && (
                        <button
                          onClick={() => setKeySearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-0.5 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 bg-black/10 dark:bg-white/5 p-1 rounded-xl border border-black/5 dark:border-white/10 text-[11px]">
                      <button
                        onClick={() => setKeyFilter('all')}
                        className={`px-2.5 py-1 rounded-lg transition-colors font-medium cursor-pointer ${keyFilter === 'all' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
                      >
                        {t('filter_all', 'Toutes')} ({apiKeys.length})
                      </button>
                      <button
                        onClick={() => setKeyFilter('used')}
                        className={`px-2.5 py-1 rounded-lg transition-colors font-medium cursor-pointer ${keyFilter === 'used' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
                      >
                        {t('filter_used', 'Utilisées')} ({apiKeys.filter(k => !!k.last_used_at).length})
                      </button>
                      <button
                        onClick={() => setKeyFilter('unused')}
                        className={`px-2.5 py-1 rounded-lg transition-colors font-medium cursor-pointer ${keyFilter === 'unused' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-slate-200'}`}
                      >
                        {t('filter_unused', 'Inactives')} ({apiKeys.filter(k => !k.last_used_at).length})
                      </button>
                    </div>
                  </div>
                )}

                {/* Bulk Action Bar (Visible when >= 1 key is selected) */}
                {selectedKeyIds.size > 0 && (
                  <div
                    className="p-3 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-150"
                    style={{
                      backgroundColor: 'rgba(16, 185, 129, 0.08)',
                      borderColor: 'rgba(16, 185, 129, 0.35)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                        <span>{t('bulk_selected_count', '{0} clé(s) sélectionnée(s)').replace('{0}', String(selectedKeyIds.size))}</span>
                      </span>
                      <button
                        onClick={() => setSelectedKeyIds(new Set())}
                        className="text-[11px] text-slate-400 hover:text-slate-200 underline ml-1 cursor-pointer"
                      >
                        {t('clear_selection', 'Désélectionner')}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Bulk Reveal / Hide */}
                      <button
                        onClick={handleBulkToggleReveal}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-700 hover:bg-black/10 dark:hover:bg-white/10 text-slate-300 text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                        title={t('bulk_toggle_reveal_tooltip', 'Afficher ou masquer toutes les clés sélectionnées')}
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-300" />
                        <span>{t('bulk_reveal_hide', 'Afficher/Masquer')}</span>
                      </button>

                      {/* Bulk Copy .env */}
                      <button
                        onClick={() => handleBulkCopyKeys('env')}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                        title={t('bulk_copy_env_tooltip', 'Copier la configuration au format .env')}
                      >
                        <Copy className="w-3.5 h-3.5 text-emerald-400" />
                        <span>{t('bulk_copy_env', 'Copier .env')}</span>
                      </button>

                      {/* Bulk Export .env file */}
                      <button
                        onClick={() => handleBulkExportKeys('env')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-700 hover:bg-black/10 dark:hover:bg-white/10 text-slate-300 text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                        title={t('bulk_export_env_file', 'Télécharger fichier .env')}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>.env</span>
                      </button>

                      {/* Bulk Export .json file */}
                      <button
                        onClick={() => handleBulkExportKeys('json')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-700 hover:bg-black/10 dark:hover:bg-white/10 text-slate-300 text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
                        title={t('bulk_export_json_file', 'Télécharger fichier .json')}
                      >
                        <FileCode2 className="w-3.5 h-3.5" />
                        <span>.json</span>
                      </button>

                      {/* Bulk Rotate */}
                      <button
                        onClick={handleBulkRotateKeys}
                        disabled={bulkOperating}
                        className="px-2.5 py-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        title={t('bulk_rotate_tooltip', 'Régénérer les tokens secrets des clés sélectionnées')}
                      >
                        <RotateCw className={`w-3.5 h-3.5 text-sky-400 ${bulkOperating ? 'animate-spin' : ''}`} />
                        <span>{t('bulk_rotate', 'Régénérer')}</span>
                      </button>

                      {/* Bulk Revoke / Delete */}
                      <button
                        onClick={handleBulkDeleteKeys}
                        disabled={bulkOperating}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        title={t('bulk_revoke_tooltip', 'Révoquer définitivement les clés sélectionnées')}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                        <span>{t('bulk_revoke', 'Révoquer')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {loadingApiKeys && apiKeys.length === 0 ? (
                  <div className="py-8 text-center text-xs opacity-50">{t('loading_api_keys', "Chargement des clés d'API...")}</div>
                ) : apiKeys.length === 0 ? (
                  <div className="py-8 text-center text-xs opacity-50">{t('no_api_keys_configured', "Aucune clé d'API configurée.")}</div>
                ) : filteredApiKeys.length === 0 ? (
                  <div className="py-8 text-center text-xs opacity-50">{t('no_matching_api_keys', "Aucune clé ne correspond à votre recherche ou filtre.")}</div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredApiKeys.map((k) => {
                      const isRevealed = !!revealedKeys[k.id];
                      const isSelected = selectedKeyIds.has(k.id);
                      return (
                        <div
                          key={k.id}
                          className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-all"
                          style={{
                            backgroundColor: isSelected ? 'rgba(16, 185, 129, 0.05)' : 'var(--surface)',
                            borderColor: isSelected ? 'rgba(16, 185, 129, 0.4)' : 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            {/* Checkbox */}
                            <button
                              type="button"
                              onClick={() => handleToggleSelectKey(k.id)}
                              className="mt-0.5 p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer shrink-0"
                              title={isSelected ? t('deselect', 'Désélectionner') : t('select', 'Sélectionner')}
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-emerald-400" />
                              ) : (
                                <Square className="w-4 h-4 text-slate-500 hover:text-slate-400" />
                              )}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs" style={{ color: 'var(--text)' }}>
                                  {k.name}
                                </span>
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-bold">
                                  {t('active_caps', 'ACTIVE')}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                                <code className="font-mono text-xs bg-black/10 dark:bg-white/5 px-2 py-0.5 rounded border border-black/5 dark:border-white/10 text-emerald-600 dark:text-emerald-400 select-all break-all">
                                  {isRevealed ? k.key : k.masked_key}
                                </code>
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => setRevealedKeys(prev => ({ ...prev, [k.id]: !prev[k.id] }))}
                                    className="p-1 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                                    title={isRevealed ? t('hide_key', 'Masquer la clé') : t('show_key', 'Afficher la clé')}
                                  >
                                    {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                  </button>
                                  <button
                                    onClick={() => handleCopyText(k.key, t('api_key_named', 'Clé d\'API "{0}"').replace('{0}', k.name))}
                                    className="p-1 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                                    title={t('copy_key', 'Copier la clé')}
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="text-[10px] opacity-40 mt-1">
                                {t('created_on', 'Créée le')} {new Date(k.created_at * 1000).toLocaleDateString()}
                                {k.last_used_at ? ` • ${t('last_used', 'Dernière utilisation')} : ${new Date(k.last_used_at * 1000).toLocaleString()}` : ` • ${t('never_used', 'Jamais utilisée')}`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 self-end sm:self-center shrink-0">
                            <button
                              onClick={() => handleDeleteApiKey(k.id, k.name)}
                              className="p-2 rounded-xl text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 border border-transparent hover:border-rose-500/20 transition-colors shrink-0 cursor-pointer"
                              title={t('revoke_this_key', 'Révoquer cette clé')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Code Integration Examples */}
              <div
                className="p-4 rounded-2xl border space-y-3"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="text-xs font-bold" style={{ color: 'var(--strong)' }}>
                  {t('quick_integration_examples', "Exemples d'Intégration Rapide")}
                </div>

                <div className="space-y-3 text-xs">
                  {/* Python OpenAI SDK */}
                  <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="px-3 py-2 bg-black/10 dark:bg-white/5 flex items-center justify-between border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span className="font-bold text-[11px] text-sky-400">{t('python_openai_sdk', '🐍 Python (Bibliothèque standard `openai`)')}</span>
                      <button
                        onClick={() => handleCopyText(`from openai import OpenAI\n\nclient = OpenAI(\n    base_url="${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000'}/v1",\n    api_key="${apiKeys[0]?.key || 'agy_sk_votre_cle'}"\n)\n\nresponse = client.chat.completions.create(\n    model="gemini-4-hydrogen",\n    messages=[{"role": "user", "content": "Bonjour !"}],\n    stream=True\n)\n\nfor chunk in response:\n    if chunk.choices[0].delta.content:\n        print(chunk.choices[0].delta.content, end="", flush=True)\n`, t('python_code_label', 'Code Python'))}
                        className="text-[10px] text-slate-400 hover:text-slate-100 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        {t('copy', 'Copier')}
                      </button>
                    </div>
                    <pre className="p-3 bg-black/20 text-[11px] font-mono overflow-x-auto text-slate-300 leading-relaxed">
{`from openai import OpenAI

client = OpenAI(
    base_url="${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000'}/v1",
    api_key="${apiKeys[0]?.key || 'agy_sk_votre_cle'}"
)

response = client.chat.completions.create(
    model="gemini-4-hydrogen",
    messages=[{"role": "user", "content": "Bonjour !"}],
    stream=True
)

for chunk in response:
    if chunk.choices[0].delta.content:
        print(chunk.choices[0].delta.content, end="", flush=True)`}
                    </pre>
                  </div>

                  {/* cURL Example */}
                  <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="px-3 py-2 bg-black/10 dark:bg-white/5 flex items-center justify-between border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span className="font-bold text-[11px] text-emerald-400">{t('curl_bash_streaming', '⚡ cURL / Bash (Streaming SSE)')}</span>
                      <button
                        onClick={() => handleCopyText(`curl -N -X POST ${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000'}/v1/chat/completions \\\n  -H "Authorization: Bearer ${apiKeys[0]?.key || 'agy_sk_votre_cle'}" \\\n  -H "Content-Type: application/json" \\\n  -d '{\n    "model": "gemini-4-hydrogen",\n    "messages": [{"role": "user", "content": "Explique le concept d'Antigravity"}],\n    "stream": true\n  }'`, t('curl_cmd_label', 'Commande cURL'))}
                        className="text-[10px] text-slate-400 hover:text-slate-100 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        {t('copy', 'Copier')}
                      </button>
                    </div>
                    <pre className="p-3 bg-black/20 text-[11px] font-mono overflow-x-auto text-slate-300 leading-relaxed">
{`curl -N -X POST ${typeof window !== 'undefined' ? window.location.origin : 'http://localhost:8000'}/v1/chat/completions \\
  -H "Authorization: Bearer ${apiKeys[0]?.key || 'agy_sk_votre_cle'}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "gemini-4-hydrogen",
    "messages": [{"role": "user", "content": "Explique le concept d'Antigravity"}],
    "stream": true
  }'`}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-6 py-4 border-t flex items-center justify-between shrink-0"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            borderColor: 'var(--border)',
          }}
        >
          <div className="text-xs">
            {savedSuccess && (
              <span className="text-emerald-500 flex items-center gap-1.5 font-medium">
                <Check className="w-4 h-4" /> {t('settings_saved_success', 'Paramètres enregistrés avec succès !')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="py-2 px-4 rounded-xl text-xs font-medium transition-colors cursor-pointer border hover:bg-black/5 dark:hover:bg-white/5"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {t('close', 'Fermer')}
            </button>
            {activeTab !== 'skills' && activeTab !== 'security' && activeTab !== 'updates' && (
              <button
                onClick={handleSave}
                disabled={saving}
                className="py-2 px-5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white font-semibold text-xs flex items-center gap-2 transition-all shadow-md shadow-sky-500/20 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? t('saving_ellipsis', 'Enregistrement...') : t('save_changes', 'Enregistrer les modifications')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

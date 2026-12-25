"use client";

import { useStoreLanguage } from "./StoreLanguage";
import StoreSwitcher, { useStoreMenu } from "./StoreSwitcher";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { useProfiles } from "@/hooks/useProfiles";
import { getAvatarLetter, getDisplayName } from "@/lib/headerDisplay";
import { parseCode, shareCode } from "@/lib/profileSchema";
import { getProfile as fetchRemoteProfile } from "@/lib/syncApi";
import { ChevronIcon, PencilIcon, PersonIcon, TrashIcon } from "./icons";

const SECTION_LABEL = "text-xs font-bold tracking-[0.2em] text-mist";
const INPUT =
  "h-11 min-w-0 flex-1 border-2 border-gold/22 bg-night px-3 text-sm text-parchment hover:border-gold focus:border-gold";
const PRIMARY_BUTTON =
  "h-11 shrink-0 -skew-x-12 cursor-pointer bg-gold px-4 text-sm font-black text-gold-ink disabled:cursor-not-allowed disabled:bg-parchment/14 disabled:text-dim";
const SECONDARY_BUTTON =
  "h-11 cursor-pointer border-2 border-gold/22 bg-panel px-4 text-sm font-bold text-parchment hover:border-gold";

type Props = Pick<ReturnType<typeof useProfiles>, "controller" | "data" | "activeProfile" | "status"> & {
  children?: ReactNode;
  onRemove?: (id: string) => void;
};

export default function ProfileManager({ controller, data, activeProfile, status, children, onRemove }: Props) {
  const { profiles } = data;
  const { store } = controller;
  const { text, language, settings } = useStoreLanguage();
  const separator = language === "en" ? " " : "：";
  const code = activeProfile && shareCode(store, activeProfile.id);
  const { open, setOpen } = useStoreMenu();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [importCode, setImportCode] = useState("");
  const importId = parseCode(store, importCode);
  const [copied, setCopied] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<"" | "notFound" | "failed">("");
  const [jsonImportMsg, setJsonImportMsg] = useState<"" | "imported" | "invalidFile" | "invalidJson">("");
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Close panel on outside click
  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open, setOpen]);

  // Focus input when creating
  useEffect(() => {
    if (creating && inputRef.current) {
      inputRef.current.focus();
    }
  }, [creating]);

  // The panel unmounts before focus moves: moving focus first would blur the rename input, and its blur saves the rename that Escape cancels.
  function closeAndFocusToggle() {
    flushSync(() => setOpen(false));
    toggleRef.current?.focus();
  }

  function handleCreate() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    controller.createProfile(trimmed);
    setNewName("");
    setCreating(false);
  }

  function handleRename(id: string) {
    const trimmed = editName.trim();
    if (trimmed) {
      controller.renameProfile(id, trimmed);
    }
    setEditingId(null);
    setEditName("");
  }

  function handleCopyCode() {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleExportJson() {
    if (!activeProfile) return;
    const json = JSON.stringify(activeProfile, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${store === "global" ? "global-" : ""}profile-${activeProfile.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setJsonImportMsg("");
    const reader = new FileReader();
    reader.onload = () => {
      if (!panelRef.current) return;
      try {
        if (controller.importProfile(JSON.parse(reader.result as string))) {
          setJsonImportMsg("imported");
          setTimeout(() => setJsonImportMsg(""), 2000);
        } else {
          setJsonImportMsg("invalidFile");
        }
      } catch {
        setJsonImportMsg("invalidJson");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  // An imported profile can have a blank name: it shows as 未命名角色, with the person icon for an avatar.
  const avatarLetter = activeProfile ? getAvatarLetter(activeProfile.name) : "";

  return (
    // Below 640px the wrapper isn't positioned, so the panel hangs from the header at full width.
    // From 640px the panel is right-aligned under the button; ml-auto pushes the button to the right
    // end of its row when it wraps alone, so the panel can't run off the left edge.
    <div
      className="ml-auto sm:relative"
      ref={panelRef}
      onKeyDown={(e) => {
        // Not while an IME is composing: Escape cancels the composition there.
        if (e.key === "Escape" && open && !e.nativeEvent.isComposing) closeAndFocusToggle();
      }}
      // Focus moving to anything outside the toggle and the panel closes the panel. With no relatedTarget, focus went nowhere: the window lost focus (as to the file chooser 匯入 JSON opens), a click landed on blank space, or the focused control was removed or disabled. None of those closes it; the mousedown listener above handles clicks outside.
      onBlur={(e) => {
        if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        id="profile-toggle"
        ref={toggleRef}
        type="button"
        onClick={() => setOpen(!open)}
        // Shift+Tab from the toggle takes focus out of the page, which gives the blur above no relatedTarget.
        onKeyDown={(e) => {
          if (e.key === "Tab" && e.shiftKey && open) setOpen(false);
        }}
        aria-expanded={open}
        // The panel is only rendered while open, and aria-controls must point at an element that exists.
        aria-controls={open ? "profile-panel" : undefined}
        className="flex h-11 cursor-pointer items-center gap-1.5 border-2 border-gold/30 bg-panel pr-2 pl-1 text-[13px] font-bold text-parchment hover:border-gold aria-expanded:border-gold sm:gap-2 sm:pr-2.5 sm:text-sm"
      >
        {/* Hidden from screen readers: it only repeats the first character of the name beside it. */}
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center bg-gold text-[15px] font-black text-gold-ink max-[360px]:hidden"
        >
          {avatarLetter || <PersonIcon className="size-4" />}
        </span>
        <span className="flex min-w-0 flex-col items-start gap-0.5 leading-tight">
          <span className="text-[11px] font-bold text-gold">
            {settings ? `${text.global} · ${language === "zh-TW" ? text[settings.region] : settings.region.toUpperCase()}` : text.tc}
          </span>
          <span className="max-w-[110px] truncate sm:max-w-[120px]">{activeProfile ? getDisplayName(activeProfile.name) : text.noProfile}</span>
        </span>
        <ChevronIcon className={`size-3 text-gold ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        // scroll-py-3.5: when Tab scrolls the panel, the focused control stops 14px from the edge, so its focus ring isn't cut off.
        <div
          id="profile-panel"
          className="absolute top-full z-50 mt-2 inset-x-[clamp(16px,3vw,40px)] sm:mt-6 sm:inset-x-auto sm:right-0 sm:w-[360px] flex max-h-[min(80dvh,calc(100dvh-6.5rem))] flex-col gap-3.5 overflow-y-auto scroll-py-3.5 border-2 border-gold/30 bg-panel p-3.5 shadow-panel *:shrink-0"
        >
          <StoreSwitcher store={store} />
          {status === "temporary" ? (
            <p className="text-sm text-danger">{text.unsaved}</p>
          ) : store === "global" && (
            <p className="text-sm text-mist">{text.shared}</p>
          )}
          {/* Profile list */}
          {profiles.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className={SECTION_LABEL}>{text.characters}</p>
              <div className="flex flex-col gap-1">
                {profiles.map((p) => {
                  const active = p.id === activeProfile?.id;
                  const displayName = getDisplayName(p.name);
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center px-2 ${active ? "bg-gold/14" : "hover:bg-panel-hover"}`}
                    >
                      {editingId === p.id ? (
                        <input
                          aria-label={text.newName}
                          maxLength={50}
                          className={INPUT}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.nativeEvent.isComposing) return;
                            if (e.key === "Enter") handleRename(p.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          onBlur={() => handleRename(p.id)}
                          autoFocus
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => controller.switchProfile(p.id)}
                          aria-current={active ? "true" : undefined}
                          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-sm"
                        >
                          <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full ${active ? "bg-gold" : "bg-dim"}`}
                          />
                          <span className="truncate">{displayName}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(p.id);
                          setEditName(p.name);
                        }}
                        aria-label={text.rename + separator + displayName}
                        title={text.rename}
                        className="grid size-11 shrink-0 cursor-pointer place-items-center text-mist"
                      >
                        <PencilIcon className="size-4" />
                      </button>
                      {profiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(text.confirm(displayName))) {
                              controller.deleteProfile(p.id);
                              onRemove?.(p.id);
                            }
                          }}
                          aria-label={text.remove + separator + displayName}
                          title={text.remove}
                          className="grid size-11 shrink-0 cursor-pointer place-items-center text-mist hover:text-danger"
                        >
                          <TrashIcon className="size-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Create profile */}
          {creating ? (
            <div className="flex gap-3">
              <input
                ref={inputRef}
                aria-label={text.name}
                maxLength={50}
                className={INPUT}
                placeholder={text.name}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Enter") handleCreate();
                  if (e.key === "Escape") setCreating(false);
                }}
              />
              <button type="button" onClick={handleCreate} className={PRIMARY_BUTTON}>
                <span className="inline-block skew-x-12">{text.add}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className={`${SECONDARY_BUTTON} w-full border-dashed`}
            >
              + {text.addCharacter}
            </button>
          )}

          {children}

          {/* Share code */}
          {status === "local" && store === "tc" && activeProfile && (
            <p className="text-sm text-mist">
              {parseCode("tc", activeProfile.id) === activeProfile.id
                ? "這個角色僅存於本機。將名稱改為 1 至 50 個字元後即可同步。"
                : "這個角色使用舊版自訂識別碼，僅存於本機。可匯出 JSON 備份。"}
            </p>
          )}
          {status === "local" && store === "global" && (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-mist">{text.privateList}</p>
              <button type="button" className={SECONDARY_BUTTON} onClick={() => controller.enableSync()}>
                {text.enable}
              </button>
            </div>
          )}
          {code && status !== "local" && status !== "temporary" && (
            <div className="flex flex-col gap-2">
              <p className={SECTION_LABEL}>{text.code}</p>
              <div className="flex items-center gap-2">
                {/* 24px lines plus the 10px padding make it 44px, as tall as the copy button. */}
                <code className="min-w-0 flex-1 bg-night p-2.5 font-mono text-[15px] leading-6 tracking-[0.12em] text-gold-light">
                  {code}
                </code>
                <button type="button" onClick={handleCopyCode} className={SECONDARY_BUTTON}>
                  {copied ? text.copied : text.copy}
                </button>
              </div>
              {store === "tc" && (status === "offline" || status === "error") && (
                <button type="button" className={SECONDARY_BUTTON} onClick={() => void controller.pull({ uploadIfNewer: true })}>
                  同步此角色
                </button>
              )}
            </div>
          )}

          {/* Import share code */}
          <div className="flex flex-col gap-2">
            <p className={SECTION_LABEL}>{text.importCode}</p>
            <div className="flex gap-3">
              {/* Geist Mono has no Chinese glyphs, so the placeholder stays in the sans face. */}
              <input
                aria-label={text.code}
                className={`${INPUT} font-mono placeholder:font-sans`}
                placeholder={store === "tc" ? "貼上分享碼" : text.codeHint}
                value={importCode}
                onChange={(e) => {
                  setImportCode(e.target.value);
                  setImportError("");
                }}
              />
              <button
                type="button"
                onClick={async () => {
                  if (!importId) return;
                  setImportLoading(true);
                  setImportError("");
                  try {
                    const remote = await fetchRemoteProfile(store, importId);
                    if (!panelRef.current) return;
                    if (remote) {
                      controller.importProfile(remote, true);
                      setImportCode("");
                    } else {
                      setImportError("notFound");
                    }
                  } catch {
                    setImportError("failed");
                  } finally {
                    setImportLoading(false);
                  }
                }}
                disabled={!importId || importLoading}
                className={PRIMARY_BUTTON}
              >
                <span className="inline-block skew-x-12">{importLoading ? text.importing : text.import}</span>
              </button>
            </div>
            {importCode.trim() && !importId && (
              <p className="text-xs text-danger">{store === "tc" ? "請使用繁中服分享碼" : text.invalidCode}</p>
            )}
            {importError && (
              <p className="text-xs text-danger">{text[importError]}</p>
            )}
          </div>

          {/* Export/Import JSON */}
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              {activeProfile && (
                <button type="button" onClick={handleExportJson} className={`${SECONDARY_BUTTON} flex-1`}>
                  {text.exportJson}
                </button>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`${SECONDARY_BUTTON} flex-1`}
              >
                {text.importJson}
              </button>
              <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            </div>
            {jsonImportMsg && (
              <p className={`text-xs ${jsonImportMsg === "imported" ? "text-aether-text" : "text-danger"}`}>
                {jsonImportMsg === "invalidFile" && store === "tc" ? "請選擇格式正確的繁中服角色檔案" : text[jsonImportMsg]}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

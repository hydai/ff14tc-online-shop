"use client";

import { useState, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { useProfiles } from "@/hooks/useProfiles";
import { getAvatarLetter, getDisplayName } from "@/lib/headerDisplay";
import { addImportedProfile } from "@/lib/profileStore";
import { getProfile as fetchRemoteProfile } from "@/lib/syncApi";
import { ChevronIcon, PencilIcon, PersonIcon, TrashIcon } from "./icons";

const SECTION_LABEL = "text-xs font-bold tracking-[0.2em] text-mist";
const INPUT =
  "h-11 min-w-0 flex-1 border-2 border-gold/22 bg-night px-3 text-sm text-parchment hover:border-gold focus:border-gold";
const PRIMARY_BUTTON =
  "h-11 shrink-0 -skew-x-12 cursor-pointer bg-gold px-4 text-sm font-black text-gold-ink disabled:cursor-not-allowed disabled:bg-parchment/14 disabled:text-dim";
const SECONDARY_BUTTON =
  "h-11 cursor-pointer border-2 border-gold/22 bg-panel px-4 text-sm font-bold text-parchment hover:border-gold";

export default function ProfileManager() {
  const { profiles, activeProfile, createProfile, switchProfile, deleteProfile, renameProfile } = useProfiles();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [importCode, setImportCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState("");
  const [jsonImportMsg, setJsonImportMsg] = useState("");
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
  }, [open]);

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
    createProfile(trimmed);
    setNewName("");
    setCreating(false);
  }

  function handleRename(id: string) {
    const trimmed = editName.trim();
    if (trimmed) {
      renameProfile(id, trimmed);
    }
    setEditingId(null);
    setEditName("");
  }

  function handleCopyCode() {
    if (!activeProfile) return;
    navigator.clipboard.writeText(activeProfile.id);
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
    a.download = `profile-${activeProfile.name}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setJsonImportMsg("");
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string);
        if (
          typeof data.id === "string" &&
          typeof data.name === "string" &&
          Array.isArray(data.purchased) &&
          Array.isArray(data.wishlist) &&
          typeof data.updatedAt === "number"
        ) {
          addImportedProfile(data, true);
          setJsonImportMsg("匯入成功");
          setTimeout(() => setJsonImportMsg(""), 2000);
        } else {
          setJsonImportMsg("檔案格式不正確");
        }
      } catch {
        setJsonImportMsg("無法解析 JSON 檔案");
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
      className="sm:relative sm:ml-auto"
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
        className="flex h-11 cursor-pointer items-center gap-2.5 border-2 border-gold/22 bg-panel pr-3 pl-1 text-sm font-bold text-parchment hover:border-gold"
      >
        {/* Hidden from screen readers: it only repeats the first character of the name beside it. */}
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center bg-gold text-[15px] font-black text-gold-ink"
        >
          {avatarLetter || <PersonIcon className="size-4" />}
        </span>
        <span className="max-w-[120px] truncate">{activeProfile ? getDisplayName(activeProfile.name) : "未選擇角色"}</span>
        <ChevronIcon className={`size-3 text-gold ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        // scroll-py-3.5: when Tab scrolls the panel, the focused control stops 14px from the edge, so its focus ring isn't cut off.
        <div
          id="profile-panel"
          className="absolute top-full z-50 mt-2 inset-x-[clamp(16px,3vw,40px)] sm:inset-x-auto sm:right-0 sm:w-80 flex max-h-[80vh] flex-col gap-3.5 overflow-y-auto scroll-py-3.5 border-2 border-gold/22 bg-panel p-3.5 shadow-panel"
        >
          {/* Profile list */}
          {profiles.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className={SECTION_LABEL}>角色列表</p>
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
                          aria-label="新的角色名稱"
                          className={INPUT}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleRename(p.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          onBlur={() => handleRename(p.id)}
                          autoFocus
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => switchProfile(p.id)}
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
                        aria-label={`重新命名：${displayName}`}
                        title="重新命名"
                        className="grid size-11 shrink-0 cursor-pointer place-items-center text-mist"
                      >
                        <PencilIcon className="size-4" />
                      </button>
                      {profiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`確定要刪除「${displayName}」嗎？`)) {
                              deleteProfile(p.id);
                            }
                          }}
                          aria-label={`刪除：${displayName}`}
                          title="刪除"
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
                aria-label="角色名稱"
                className={INPUT}
                placeholder="角色名稱"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreate();
                  if (e.key === "Escape") setCreating(false);
                }}
              />
              <button type="button" onClick={handleCreate} className={PRIMARY_BUTTON}>
                <span className="inline-block skew-x-12">新增</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreating(true)}
              className={`${SECONDARY_BUTTON} w-full border-dashed`}
            >
              + 新增角色
            </button>
          )}

          {/* Share code */}
          {activeProfile && (
            <div className="flex flex-col gap-2">
              <p className={SECTION_LABEL}>分享碼</p>
              <div className="flex items-center gap-2">
                {/* 24px lines plus the 10px padding make it 44px, as tall as the copy button. */}
                <code className="min-w-0 flex-1 bg-night p-2.5 font-mono text-[15px] leading-6 tracking-[0.12em] text-gold-light">
                  {activeProfile.id}
                </code>
                <button type="button" onClick={handleCopyCode} className={SECONDARY_BUTTON}>
                  {copied ? "已複製" : "複製"}
                </button>
              </div>
            </div>
          )}

          {/* Import share code */}
          <div className="flex flex-col gap-2">
            <p className={SECTION_LABEL}>匯入碼</p>
            <div className="flex gap-3">
              {/* Geist Mono has no Chinese glyphs, so the placeholder stays in the sans face. */}
              <input
                aria-label="分享碼"
                className={`${INPUT} font-mono placeholder:font-sans`}
                placeholder="貼上分享碼"
                value={importCode}
                onChange={(e) => setImportCode(e.target.value)}
              />
              <button
                type="button"
                onClick={async () => {
                  const code = importCode.trim();
                  if (code.length !== 8) return;
                  setImportLoading(true);
                  setImportError("");
                  try {
                    const remote = await fetchRemoteProfile(code);
                    if (remote) {
                      addImportedProfile(remote, true);
                      setImportCode("");
                    } else {
                      setImportError("找不到此分享碼");
                    }
                  } catch {
                    setImportError("匯入失敗，請稍後再試");
                  } finally {
                    setImportLoading(false);
                  }
                }}
                disabled={importCode.trim().length !== 8 || importLoading}
                className={PRIMARY_BUTTON}
              >
                <span className="inline-block skew-x-12">{importLoading ? "匯入中…" : "匯入"}</span>
              </button>
            </div>
            {importError && (
              <p className="text-xs text-danger">{importError}</p>
            )}
          </div>

          {/* Export/Import JSON */}
          {activeProfile && (
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <button type="button" onClick={handleExportJson} className={`${SECONDARY_BUTTON} flex-1`}>
                  匯出 JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`${SECONDARY_BUTTON} flex-1`}
                >
                  匯入 JSON
                </button>
                <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportJson} className="hidden" />
              </div>
              {jsonImportMsg && (
                <p className={`text-xs ${jsonImportMsg === "匯入成功" ? "text-aether-text" : "text-danger"}`}>
                  {jsonImportMsg}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

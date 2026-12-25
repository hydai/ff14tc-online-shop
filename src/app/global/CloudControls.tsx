import { useState } from "react";
import { useStoreLanguage } from "@/components/StoreLanguage";
import type { useProfiles } from "@/hooks/useProfiles";
import { groupOf } from "@/lib/accountGroups";
import { isAccountCode, maxMembers } from "@/lib/cloudAccount";
import { accountText } from "./accountText";
import type { useCloudAccount } from "./useCloudAccount";

const button = "min-h-11 cursor-pointer border border-gold/30 px-2 hover:border-gold disabled:cursor-default disabled:text-dim";
const primary = "min-h-11 cursor-pointer bg-gold px-3 font-bold text-gold-ink disabled:bg-parchment/14 disabled:text-dim";
const hint = "text-xs leading-relaxed text-mist";

function AdminCode({ code }: { code: string }) {
  const { language, text } = useStoreLanguage();
  const t = accountText[language];
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <p className="font-bold text-gold">{t.code}</p>
      <p className={hint}>{t.warning}</p>
      {visible && <code className="select-all bg-night p-2 text-sm wrap-anywhere text-gold-light">{code}</code>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button + " flex-1"} onClick={() => setVisible(!visible)}>
          {visible ? t.conceal : t.reveal}
        </button>
        <button type="button" className={button + " flex-1"} onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            setVisible(true);
          }
        }}>{copied ? text.copied : t.copy}</button>
      </div>
    </>
  );
}

export default function CloudControls({ cloud, profiles }: {
  cloud: ReturnType<typeof useCloudAccount>;
  profiles: ReturnType<typeof useProfiles>;
}) {
  const { language, text } = useStoreLanguage();
  const t = accountText[language];
  const [input, setInput] = useState("");
  const code = input.trim();
  const { activeProfile: active, data, status } = profiles;
  const {
    sharing, manager, accounts, managerOf, local, localMembers, privateMember, busy,
    error, recovery, create, edit, run, forget,
  } = cloud;
  const full = (localMembers?.length ?? 0) > maxMembers;
  const linked = sharing.view?.linked;
  const stale = !!manager && (manager.pending || linked === false);

  return (
    <fieldset disabled={busy} className="flex min-w-0 flex-col gap-2 pb-3 text-sm" aria-busy={busy}>
      {sharing.failed && <p role="alert" className="text-danger">{t.readFailed}</p>}
      {stale && <p className={hint}>{manager?.pending ? busy ? text.status.syncing : t.pending : t.stale}</p>}
      {sharing.failed || linked || stale ? (
        <button type="button" className={button} onClick={sharing.refresh}>{t.refresh}</button>
      ) : null}
      {manager ? (
        <>
          <AdminCode key={manager.code} code={manager.code} />
          {!stale && manager.members.map((id) => {
            const name = data.profiles.find((p) => p.id === id)?.name ?? t.removed;
            return (
              <div key={id} className="flex items-center gap-2 bg-night pl-2">
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                {manager.members.length > 1 && (
                  <button type="button" className={button} aria-label={t.remove + " " + name}
                    onClick={() => { if (confirm(t.confirmRemove(name))) edit("remove", id); }}>{t.remove}</button>
                )}
              </div>
            );
          })}
          {!stale && (manager.members.length === maxMembers ? <p className={hint}>{t.limit(maxMembers)}</p> :
            data.profiles.filter((p) => !managerOf(p.id) && p.id !== data.localOnlyId &&
              local.value && !groupOf(local.value, p.id)).map((p) => (
              <div key={p.id} className="flex items-center gap-2 pl-2">
                <span className="min-w-0 flex-1 wrap-anywhere">{p.name}</span>
                <button type="button" className={button} aria-label={t.add + " " + p.name}
                  onClick={() => edit("add", p.id)}>{t.add}</button>
              </div>
            )))}
          <button type="button" className={button}
            onClick={() => void run({ action: "open", code: manager.code })}>{t.reload}</button>
          <button type="button" className={button}
            onClick={() => { if (confirm(t.confirmForget)) forget(manager.code); }}>{t.forget}</button>
          {!stale && <button type="button" className={button + " text-danger"}
            onClick={() => { if (confirm(t.confirmDissolve)) void run({ action: "dissolve", code: manager.code }); }}>
            {t.dissolve}
          </button>}
        </>
      ) : linked ? <p className={hint}>{t.linked}</p> : active && accounts && local.value && (
        <>
          <p className={hint}>{privateMember ? t.syncFirst : full ? t.limit(maxMembers) : t.enableNote}</p>
          <button type="button" className={primary}
            disabled={privateMember || full || status !== "synced" || !sharing.view} onClick={create}>
            {t.enable}
          </button>
        </>
      )}
      {accounts && (
        <form className="flex flex-col gap-2 border-t border-gold/20 pt-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (isAccountCode(code) && await run({ action: "open", code })) setInput("");
          }}>
          <label className="flex flex-col gap-2 text-xs font-bold text-mist">
            {t.code}
            <input type="password" autoComplete="off" spellCheck={false} placeholder="A-…"
              className="h-11 min-w-0 border-2 border-gold/22 bg-night px-3 text-sm text-parchment focus:border-gold"
              value={input} onChange={(event) => setInput(event.target.value)} />
          </label>
          <button className={button} type="submit" disabled={!isAccountCode(code)}>{t.open}</button>
        </form>
      )}
      {!accounts && <p className="text-danger" role="alert">{text.groupError}</p>}
      {error && <p className="text-danger" role="alert">{t[error]}</p>}
      {recovery && recovery !== manager?.code && <AdminCode code={recovery} />}
    </fieldset>
  );
}

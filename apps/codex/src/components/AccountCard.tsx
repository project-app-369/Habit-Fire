"use client";
import { useEffect, useState } from "react";
import { api, type ProfileData } from "@/lib/api";
import { useLocale } from "./i18n/LocaleProvider";
import { useToast } from "./Toasts";
export function AccountCard({ user, onSaved, onSynced }: {
    user: ProfileData['user'];
    onSynced?: (data:ProfileData)=>void;
    onSaved: (u: ProfileData['user']) => void;
}) {
    const { t } = useLocale(), toast = useToast(), [name, setName] = useState(user.displayName), [busy, setBusy] = useState(false), [status, setStatus] = useState('Account connected');
    useEffect(()=>setName(user.displayName),[user.displayName]);
    async function sync() { setBusy(true); try {
        const result = await api<ProfileData>('/api/profile');
        onSaved(result.user);
        onSynced?.(result);
        setStatus('Synced just now');
    }
    catch (e) {
        setStatus('Sync failed');
        toast('error', (e as Error).message);
    }
    finally {
        setBusy(false);
    } }
    return <section className="card account-sync-card"><h2>{t('Account & sync')}</h2><p className="break-words">{user.email}</p><p className="meta" role="status">{t(status)}</p><form onSubmit={async (e) => { e.preventDefault(); if (busy)
        return; setBusy(true); try {
        const result = await api<{
            user: ProfileData['user'];
        }>('/api/settings', { method: 'PATCH', body: { displayName: name } });
        onSaved(result.user);
        toast('info', t('Settings saved'));
    }
    catch (e) {
        toast('error', (e as Error).message);
    }
    finally {
        setBusy(false);
    } }}><label>{t('Name')}<input className="input" maxLength={60} required value={name} onChange={e => setName(e.target.value)}/></label><button type="submit" className="btn btn-primary" disabled={busy || !name.trim()}>{t('Save')}</button></form><div className="flex flex-wrap gap-2"><button className="btn btn-ghost" disabled={busy} onClick={() => void sync()}>{t('Sync now')}</button><button className="btn btn-ghost" disabled={busy} onClick={async () => { setBusy(true); try {
        await api('/api/auth/logout', { method: 'POST' });
        window.location.href = '/profile';
    }
    catch (e) {
        toast('error', (e as Error).message);
        setBusy(false);
    } }}>{t('Sign out')}</button></div></section>;
}

/**
 *  © 2025 Nova Bowley. Licensed under the MIT License. See LICENSE.
 */

import { useEffect, useState } from 'react';
import { Icon } from '@/components';
import { env } from '@/env';

const currentYear = new Date().getFullYear();

type PhrasePart = string | { icon: string; className?: string };
interface PowerPhrase {
	parts: PhrasePart[];
}

const POWER_PHRASES: PowerPhrase[] = [
	{
		parts: [{ icon: 'simple-icons:tesco' }, ' meal deals'],
	},
	{
		parts: [
			'huffing ',
			{ icon: 'arcticons:greggs', className: 'scale-110' },
			' steakbakes like they are glue',
		],
	},
	{
		parts: [{ icon: 'tabler:brand-grindr' }, ' hookups'],
	},
	{
		parts: ['infinite ', { icon: 'simple-icons:redbull' }, ' cans'],
	},
	{
		parts: [
			'waiting for ',
			{ icon: 'simple-icons:nationalrail' },
			' to update the PIS',
		],
	},
];

export function Footer() {
	const [phrase, setPhrase] = useState<PowerPhrase>(POWER_PHRASES[0]);
	const [placement, setPlacement] = useState<string>('dev');

	useEffect(() => {
		setPhrase(POWER_PHRASES[Math.floor(Math.random() * POWER_PHRASES.length)]);
	}, []);
	const [commit, setCommit] = useState<string | null>(null);
	const [commitUrl, setCommitUrl] = useState<string | null>(null);
	useEffect(() => {
		let aborted = false;
		(async () => {
			try {
				const res = await fetch('/api/placement', {
					headers: { Accept: 'application/json' },
				});
				if (!res.ok) throw new Error(String(res.status));
				const json = (await res.json()) as {
					placement?: string;
				};
				if (!aborted) {
					setPlacement(json?.placement || 'dev');
				}
			} catch {
				if (!aborted) setPlacement('dev');
			}
		})();
		return () => {
			aborted = true;
		};
	}, []);

	// Try Worker proxy first, then fall back to public GitHub API for public repos
	useEffect(() => {
		let aborted = false;
		(async () => {
			if (commit) return;
			// 1) Try server-side proxy (works with private repos using a server token)
			try {
				const r = await fetch('/api/commit', {
					headers: { Accept: 'application/json' },
				});
				if (r.ok) {
					const j = (await r.json()) as {
						commit?: string | null;
						url?: string | null;
					};
					if (!aborted && j?.commit) {
						setCommit(j.commit);
						if (j.url) setCommitUrl(j.url);
						return;
					}
				}
			} catch {}
			// 2) Public GitHub API fallback (requires VITE_REPO_URL and public repo)
			if (!env.VITE_REPO_URL) return;
			try {
				const u = new URL(env.VITE_REPO_URL);
				const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
				if (parts.length < 2) return;
				const owner = parts[0];
				const repo = parts[1];
				const commitsRes = await fetch(
					`https://api.github.com/repos/${owner}/${repo}/commits?per_page=1`,
					{ headers: { Accept: 'application/vnd.github+json' } },
				);
				if (!commitsRes.ok) return;
				const commits = (await commitsRes.json()) as Array<{ sha?: string }>;
				const full = commits?.[0]?.sha || '';
				if (!aborted && full) {
					setCommit(full.slice(0, 7));
					// Set a fully-qualified commit URL using the full SHA
					setCommitUrl(
						`${env.VITE_REPO_URL.replace(/\/$/, '')}/commit/${full}`,
					);
				}
			} catch {}
		})();
		return () => {
			aborted = true;
		};
	}, [commit]);
	return (
		<footer className="w-full fixed left-0 bottom-0 z-50 bg-[#232a32]/95 backdrop-blur text-white py-6 text-center text-sm select-none">
			{/* Edge placement and commit in the footer corner */}
			<div className="absolute right-2 bottom-2 sm:right-3 sm:bottom-3 text-xs opacity-60 hover:opacity-100 transition-opacity flex items-center gap-2">
				{commit
					? (() => {
							const href =
								commitUrl ||
								(env.VITE_REPO_URL
									? `${env.VITE_REPO_URL.replace(/\/$/, '')}/commit/${commit}`
									: null);
							return href ? (
								<a
									className="font-mono underline decoration-1"
									href={href}
									target="_blank"
									rel="noopener noreferrer"
								>
									Commit: {commit}
								</a>
							) : (
								<button
									type="button"
									title="Copy commit hash"
									className="font-mono opacity-80 hover:opacity-100"
									onClick={() =>
										navigator.clipboard?.writeText(commit).catch(() => {})
									}
								>
									Commit: {commit}
								</button>
							);
						})()
					: null}
				<span className="font-mono">Edge: {placement}</span>
			</div>
			<div className="mb-2">&copy; 2024 - {currentYear} Nova Bowley</div>
			<div className="mb-2 flex justify-center items-center gap-2">
				<span>Powered by</span>
				<span className="flex items-center gap-2 italic">
					{phrase.parts.map((part) => {
						if (typeof part === 'string') {
							return <span key={`text-${part}`}>{part}</span>;
						}
						return (
							<Icon
								key={`icon-${part.icon}-${part.className ?? 'na'}`}
								icon={part.icon}
								className={['h-6 w-6 inline-block align-middle', part.className]
									.filter(Boolean)
									.join(' ')}
							/>
						);
					})}
				</span>
			</div>
			<nav className="flex justify-center gap-6 mt-2">
				<a href="/" className="flex items-center gap-1 hover:underline">
					<Icon icon="line-md:home" className="h-6 w-6" />
					Home
				</a>
				<a href="/about" className="flex items-center gap-1 hover:underline">
					<Icon icon="line-md:account" className="h-6 w-6" />
					About
				</a>
				<a href="/contact" className="flex items-center gap-1 hover:underline">
					<Icon icon="line-md:phone" className="h-6 w-6" />
					Contact
				</a>
			</nav>
		</footer>
	);
}

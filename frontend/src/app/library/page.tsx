"use client";

import { useEffect, useState } from "react";
import { BookOpen, Clock, ExternalLink } from "lucide-react";
import { fetchLibrary, type LibraryArticle } from "@/lib/api";

export default function LibraryPage() {
  const [articles, setArticles] = useState<LibraryArticle[]>([]);
  const [activeId, setActiveId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLibrary()
      .then((list) => {
        setArticles(list);
        if (list.length) setActiveId(list[0].id);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const current = articles.find((a) => a.id === activeId) ?? articles[0] ?? null;

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-100">Post-Quantum Research Library</h1>
        <p className="mt-1 text-base text-slate-300">
          Reference-backed explainers covering quantum threats, Shor&apos;s algorithm, Grover&apos;s
          algorithm, NIST FIPS 203/204/205 standards, and layer-by-layer assessment.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {loading && articles.length === 0 && !error && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-card p-4 text-sm text-slate-200">
          <div className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <span>Loading research library…</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-2 lg:col-span-4">
          {articles.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setActiveId(a.id)}
              className={`w-full rounded-xl border p-4 text-left transition ${
                current?.id === a.id
                  ? "border-brand bg-brand/10"
                  : "border-line bg-card hover:border-slate-600"
              }`}
            >
              <div className="flex items-center justify-between text-sm text-slate-400">
                <span className="font-medium text-brand">{a.category}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {a.reading_minutes} min
                </span>
              </div>
              <div className="mt-1.5 text-sm font-semibold text-slate-100">{a.title}</div>
              <p className="mt-1 text-sm text-slate-400 line-clamp-2">{a.summary}</p>
            </button>
          ))}
        </div>

        {current && (
          <div className="rounded-2xl border border-line bg-card p-6 space-y-5 lg:col-span-8">
            <div>
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <span className="rounded-full border border-brand/30 bg-brand/10 px-2.5 py-0.5 text-brand">
                  {current.category}
                </span>
                <span>{current.reading_minutes} min read</span>
                <span>· Verified {current.verified_at}</span>
              </div>
              <h2 className="mt-2.5 text-xl font-bold text-slate-100">{current.title}</h2>
              <p className="mt-1.5 text-sm text-slate-300">{current.summary}</p>
            </div>

            <div className="space-y-4">
              {current.sections.map((s) => (
                <section key={s.heading} className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-100">{s.heading}</h3>
                  <p className="text-sm leading-relaxed text-slate-300">{s.body}</p>
                </section>
              ))}
            </div>

            <div className="rounded-xl border border-line bg-canvas/70 p-4">
              <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-brand">
                <BookOpen className="h-3.5 w-3.5" /> Key Takeaways
              </div>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">
                {current.key_takeaways.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>

            <div className="border-t border-line pt-4">
              <div className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-400">
                Primary References
              </div>
              <ul className="space-y-1">
                {current.references.map((r) => (
                  <li key={r.url}>
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm text-cyan hover:underline"
                    >
                      {r.title} <ExternalLink className="h-3 w-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import React from 'react';
import publicSeo from '../config/public-seo.json';

export function HomeIntroduction() {
  return (
    <section className="mx-auto w-full max-w-5xl px-5 py-5 text-brand-text-light" aria-labelledby="discovery-intro">
      <h1 id="discovery-intro" className="title-font text-xl font-bold">MovieMonk AI</h1>
      <p className="mt-1 text-sm text-brand-text-dark">
        Discover movies, TV shows, and the people behind them. Search by title, actor, or mood
        for AI-assisted recommendations, cast details, and streaming guides.
      </p>
      <nav className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Start exploring">
        <a className="underline underline-offset-4" href="/search">Search MovieMonk AI</a>
        {publicSeo.featured.map(({ type, id, name }) => (
          <a className="underline underline-offset-4" key={id} href={`/${type}/${id}`}>{name}</a>
        ))}
      </nav>
    </section>
  );
}

export function HomePrerender() {
  return (
    <main className="min-h-screen bg-brand-bg pt-8">
      <HomeIntroduction />
    </main>
  );
}

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-bg p-6 text-brand-text-light">
      <div className="glass-panel max-w-lg rounded-3xl p-8 text-center">
        <h1 className="title-font text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-sm text-brand-text-dark">This MovieMonk AI link may be outdated.</p>
        <nav className="mt-4 flex flex-wrap justify-center gap-4" aria-label="Continue exploring">
          <a className="underline underline-offset-4" href="/">Go home</a>
          <a className="underline underline-offset-4" href="/search">Search MovieMonk AI</a>
        </nav>
      </div>
    </main>
  );
}

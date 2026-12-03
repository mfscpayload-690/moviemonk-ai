import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadEnv, type Plugin } from 'vite';
import { HomePrerender, NotFoundPage } from '../components/PublicPageContent';
import { getPageMetadata, getSeoTags, NOINDEX, type PageMetadata } from '../lib/pageSeo';
import { escapeXml, SITE_NAME } from '../lib/seo';

function renderHead(page: PageMetadata, preview: boolean): string {
  return getSeoTags(page, preview).map(({ key, element, attrs, text }) => {
    const attributes = Object.entries({ ...attrs, 'data-seo': key })
      .map(([name, value]) => ` ${name}="${escapeXml(value)}"`).join('');
    if (element === 'link' || element === 'meta') return `<${element}${attributes}>`;
    return `<${element}${attributes}>${element === 'title' ? escapeXml(text || '') : text}</${element}>`;
  }).join('\n  ');
}

export function prerenderSeo(mode: string): Plugin {
  const preview = Boolean(process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production');
  const env = loadEnv(mode, process.cwd(), ['VITE_GOOGLE_SITE_VERIFICATION', 'VITE_BING_SITE_VERIFICATION']);
  const verification = preview ? '' : [
    ['google-site-verification', env.VITE_GOOGLE_SITE_VERIFICATION],
    ['msvalidate.01', env.VITE_BING_SITE_VERIFICATION],
  ].filter(([, value]) => Boolean(value?.trim()))
    .map(([name, value]) => `<meta name="${name}" content="${escapeXml(value.trim())}">`).join('\n  ');

  return {
    name: 'moviemonk-prerender',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const entry = bundle['index.html'];
        if (!entry || entry.type !== 'asset' || typeof entry.source !== 'string') {
          this.error('SEO prerender requires the built index.html asset.');
        }
        const template = preview ? entry.source.replace('<html lang="en">', '<html lang="en" data-seo-preview>') : entry.source;
        if (!template.includes('<!--app-head-->') || !template.includes('<!--app-content-->')) {
          this.error('SEO prerender could not find the HTML template markers.');
        }

        const render = (page: PageMetadata, body = '', extraHead = '', html = template) =>
          html.replace('<!--app-head-->', () => [renderHead(page, preview), extraHead].filter(Boolean).join('\n  '))
            .replace('<!--app-content-->', () => body);

        entry.source = render(getPageMetadata('/', ''), renderToStaticMarkup(<HomePrerender />), verification);
        this.emitFile({ type: 'asset', fileName: 'app-shell.html', source: render({ title: SITE_NAME }) });
        this.emitFile({ type: 'asset', fileName: 'utility-shell.html', source: render({ title: SITE_NAME, robots: NOINDEX }) });

        const staticTemplate = template
          .replace(/<script\b[^>]*type="module"[^>]*><\/script>/g, '')
          .replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '');
        this.emitFile({
          type: 'asset',
          fileName: '404.html',
          source: render(getPageMetadata('/404.html', ''), renderToStaticMarkup(<NotFoundPage />), '', staticTemplate),
        });
      },
    },
  };
}

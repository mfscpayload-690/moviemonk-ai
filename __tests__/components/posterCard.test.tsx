import { renderToStaticMarkup } from 'react-dom/server';
import PosterCard from '../../components/PosterCard';
import ContentCarousel from '../../components/ContentCarousel';
import type { DiscoveryItem } from '../../types';

const poster: DiscoveryItem = {
  id: 550,
  tmdb_id: '550',
  media_type: 'movie',
  title: 'Fight Club',
  year: '1999',
  overview: '',
  poster_url: '',
  backdrop_url: '',
  rating: null,
  genre_ids: [],
};

function renderPoster(overrides: Record<string, unknown>) {
  return renderToStaticMarkup(
    <PosterCard item={{ ...poster, ...overrides }} onOpenTitle={jest.fn()} />,
  );
}

test.each([true, false])('carousel preserves every title link with lowPower=%s', (lowPower) => {
  const items = Array.from({ length: 18 }, (_, index) => ({
    ...poster,
    id: index + 1,
    title: `Film ${index + 1}`,
    poster_url: `https://image.tmdb.org/t/p/w342/${index}.jpg`
  }));
  const html = renderToStaticMarkup(
    <ContentCarousel sectionKey="trending" title="Trending" items={items}
      lowPower={lowPower} belowFold={false} onOpenTitle={jest.fn()} />
  );
  for (const item of items) expect(html).toContain(`href="/movie/${item.id}"`);
  expect(html.match(/class="discovery-poster-image"/g)).toHaveLength(lowPower ? 5 : items.length);
});

test.each(['movie', 'tv'])('renders a local canonical link for a valid %s', (mediaType) => {
  expect(renderPoster({ media_type: mediaType })).toContain(`href="/${mediaType}/550"`);
});

test.each([{ media_type: 'unknown' }, { id: '550' }, { id: -1 }, { id: 1.5 }])(
  'renders a non-navigable poster for unsupported data %j',
  (overrides) => {
    const markup = renderPoster(overrides);
    expect(markup).toContain('Fight Club');
    expect(markup).not.toContain('href=');
  },
);

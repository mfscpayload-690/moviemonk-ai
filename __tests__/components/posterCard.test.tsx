import { renderToStaticMarkup } from 'react-dom/server';
import PosterCard from '../../components/PosterCard';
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

test.each([
  'https://image.tmdb.org/t/p/w342/poster.jpg',
  'https://static.tvmaze.com/uploads/images/original_untouched/1/123.jpg',
])('renders a trusted discovery poster from %s', (url) => {
  const html = renderPoster({ poster_url: url + '?tracking=1#fragment' });
  expect(html).toContain(`src="${url}"`);
  expect(html).not.toContain('tracking');
});

test.each([
  null, 123, 'bad URL', 'data:image/png;base64,AA==', 'javascript:void(0)',
  '//image.tmdb.org/t/p/w342/poster.jpg',
  'http://image.tmdb.org/t/p/w342/poster.jpg',
  'https://image.tmdb.org.example.org/t/p/w342/poster.jpg',
  'https://user@image.tmdb.org/t/p/w342/poster.jpg',
  'https://image.tmdb.org:8443/t/p/w342/poster.jpg',
  'https://image.tmdb.org/t/p/../../other',
])('falls back without breaking title navigation for poster source %j', (poster_url) => {
  const html = renderPoster({ poster_url });
  expect(html).not.toContain('<img');
  expect(html).toContain('discovery-poster-empty');
  expect(html).toContain('href="/movie/550"');
});

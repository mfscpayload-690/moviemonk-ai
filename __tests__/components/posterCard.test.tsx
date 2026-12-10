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

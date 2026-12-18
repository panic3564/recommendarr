export type GenreMediaType = 'movie' | 'series' | 'tv';

export const MOVIE_GENRE_MAP: Record<number, string> = {
    28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy',
    80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family',
    14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
    9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie',
    53: 'Thriller', 10752: 'War', 37: 'Western',
};

export const TV_GENRE_MAP: Record<number, string> = {
    10759: 'Action & Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
    99: 'Documentary', 18: 'Drama', 10751: 'Family', 10762: 'Kids',
    9648: 'Mystery', 10763: 'News', 10764: 'Reality', 10765: 'Sci-Fi & Fantasy',
    10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics', 37: 'Western',
};

export const GENRE_MAP: Record<number, string> = {
    ...MOVIE_GENRE_MAP,
    ...TV_GENRE_MAP,
};

const GENRE_EQUIVALENCE_GROUPS = [
    ['action', 'action & adventure'],
    ['adventure', 'action & adventure'],
    ['sci-fi', 'sci-fi & fantasy'],
    ['fantasy', 'sci-fi & fantasy'],
    ['family', 'kids'],
    ['war', 'war & politics'],
];

export function normalizeGenre(genre: string): string {
    return genre.trim().toLowerCase();
}

export function genreMatches(first: string, second: string): boolean {
    const left = normalizeGenre(first);
    const right = normalizeGenre(second);
    if (left === right) return true;
    return GENRE_EQUIVALENCE_GROUPS.some(
        (group) => group.includes(left) && group.includes(right)
    );
}

export function getGenreMap(mediaType: GenreMediaType): Record<number, string> {
    return mediaType === 'movie' ? MOVIE_GENRE_MAP : TV_GENRE_MAP;
}

export function mapGenreIds(ids: number[] | undefined, mediaType: GenreMediaType): string[] {
    const genreMap = getGenreMap(mediaType);
    return (ids || [])
        .map((id) => genreMap[id])
        .filter((genre): genre is string => Boolean(genre));
}

export function getGenreIdsForFilters(genres: string[], mediaType: GenreMediaType): number[] {
    const genreMap = getGenreMap(mediaType);
    const ids = new Set<number>();
    for (const [id, name] of Object.entries(genreMap)) {
        if (genres.some((genre) => genreMatches(genre, name))) {
            ids.add(Number(id));
        }
    }
    return Array.from(ids);
}

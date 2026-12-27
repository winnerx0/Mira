export const ANI_LIST_TOKEN = 'anilist.oauth';
const ENDPOINT = 'https://graphql.anilist.co';

export interface AniListPerson {
  readonly id: number;
  readonly name: { readonly full: string | null };
  readonly image?: { readonly medium?: string | null } | null;
}

export interface AniListManga {
  readonly title: {
    readonly english?: string | null;
    readonly romaji?: string | null;
    readonly native?: string | null;
  };
  readonly siteUrl: string;
  readonly isAdult: boolean;
  readonly averageScore: number | null;
  readonly staff: {
    readonly edges: readonly {
      readonly role: string;
      readonly node: AniListPerson;
    }[];
  };
  readonly characters: {
    readonly nodes: readonly AniListPerson[];
  };
}

export async function aniListRequest<T>(
  query: string,
  variables: Record<string, unknown>,
  options: { token?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    signal: options.signal,
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: 'Bearer ' + options.token } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error('AniList request failed');
  const result = (await response.json()) as { data?: T; errors?: unknown[] };
  if (!result.data || result.errors?.length)
    throw new Error('AniList request failed');
  return result.data;
}

export async function loadAniListManga(
  id: number | undefined,
  title: string,
  signal: AbortSignal,
) {
  const query = `query ($id:Int,$search:String){Media(id:$id, search:$search, type:MANGA, isAdult:false){
 title{english romaji native} siteUrl isAdult averageScore
 staff(perPage:8){edges{role node{id name{full} image{medium}}}}
 characters(perPage:12){nodes{id name{full} image{medium}}}
 }}`;
  const { Media } = await aniListRequest<{ Media: AniListManga | null }>(
    query,
    id ? { id } : { search: title },
    { signal },
  );
  const normalize = (name: string) => name.trim().toLowerCase();
  return Media &&
    !Media.isAdult &&
    (id ||
      Object.values(Media.title).some(
        name => name && normalize(name) === normalize(title),
      ))
    ? Media
    : null;
}

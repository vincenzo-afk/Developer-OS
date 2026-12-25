/** A page fetched by the server, reduced to data the client can safely render. */
export type PageNode =
  | string
  | { tag: string; href?: string; src?: string; alt?: string; children: PageNode[] };

export type OpenedPage = {
  /** Address after redirects. */
  url: string;
  title: string;
  /** Whether the site allows other sites to show it in a frame. */
  embeddable: boolean;
  content: PageNode[];
};

export type RawPage = {
  url: string;
  status: number;
  statusText: string;
  headers: [string, string][];
  body: string;
};

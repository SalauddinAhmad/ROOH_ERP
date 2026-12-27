import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Check, Clock3, LayoutGrid, Search, Star } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Section } from "@/lib/modules";
import { Button } from "@/components/ui/button";
import { SheetTitle } from "@/components/ui/sheet";

const FAVORITES_KEY = "rooh-task-favorites-v1";
const RECENTS_KEY = "rooh-task-recents-v1";

function readList(key: string) {
  if (typeof window === "undefined") return [] as string[];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function writeList(key: string, value: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* preferences remain in memory */
  }
}

export function TaskNavigator({
  section,
  onNavigate,
  embedded = false,
}: {
  section: Section;
  onNavigate: () => void;
  embedded?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [activeMenu, setActiveMenu] = useState<string | null>(section.menus[0]?.name ?? null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recents, setRecents] = useState<string[]>([]);

  useEffect(() => {
    setFavorites(readList(FAVORITES_KEY));
    setRecents(readList(RECENTS_KEY));
  }, []);

  useEffect(() => {
    setQuery("");
    setActiveMenu(section.menus[0]?.name ?? null);
  }, [section.id, section.menus]);

  const pages = useMemo(
    () =>
      section.menus
        .flatMap((menu) => menu.pages.map((page) => ({ ...page, menu: menu.name })))
        .filter((page) => page.built),
    [section],
  );
  const normalized = query.trim().toLowerCase();
  const visible = normalized
    ? pages.filter((page) => `${page.name} ${page.menu}`.toLowerCase().includes(normalized))
    : pages.filter((page) => activeMenu === null || page.menu === activeMenu);
  const favoritePages = favorites
    .map((path) => pages.find((page) => page.built === path))
    .filter((page): page is (typeof pages)[number] => Boolean(page))
    .slice(0, 3);
  const recentPages = recents
    .map((path) => pages.find((page) => page.built === path))
    .filter((page): page is (typeof pages)[number] => Boolean(page))
    .slice(0, 3);
  const shortcuts = favoritePages.length ? favoritePages : recentPages;

  const toggleFavorite = (path: string) => {
    const next = favorites.includes(path)
      ? favorites.filter((item) => item !== path)
      : [path, ...favorites].slice(0, 12);
    setFavorites(next);
    writeList(FAVORITES_KEY, next);
  };

  const visit = (path: string) => {
    const next = [path, ...recents.filter((item) => item !== path)].slice(0, 12);
    setRecents(next);
    writeList(RECENTS_KEY, next);
    onNavigate();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b px-5 pb-4 pt-1">
        {embedded ? (
          <h2 className="text-xl font-bold text-primary">{section.label}</h2>
        ) : (
          <SheetTitle className="pr-8 text-xl font-bold text-primary">{section.label}</SheetTitle>
        )}
        <p className="mt-0.5 text-xs text-muted-foreground">{pages.length} pages available</p>
        <label className="relative mt-4 block">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <span className="sr-only">Search {section.label} pages</span>
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pages…"
            className="h-11 w-full rounded-xl border bg-muted/50 pl-10 pr-3 text-sm outline-none transition focus:border-brand focus:bg-card focus:ring-2 focus:ring-brand/15"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {!normalized && (
          <section className="mb-5" aria-label="Task groups">
            <p className="mb-2 text-[10px] font-bold uppercase text-muted-foreground">Groups</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { name: null, label: "All tasks", count: pages.length },
                ...section.menus.map((menu) => ({
                  name: menu.name,
                  label: menu.name,
                  count: pages.filter((page) => page.menu === menu.name).length,
                })),
              ].map((group) => (
                <Button
                  key={group.name ?? "all"}
                  type="button"
                  variant="outline"
                  aria-pressed={activeMenu === group.name}
                  aria-controls="navigator-tasks"
                  onClick={() => setActiveMenu(group.name)}
                  className={`min-h-12 h-auto justify-start gap-2 rounded-lg px-3 py-2 text-left text-xs whitespace-normal shadow-none ${activeMenu === group.name ? "border-primary bg-secondary text-primary hover:bg-secondary" : "bg-card text-foreground hover:border-brand hover:bg-brand-soft"}`}
                >
                  {activeMenu === group.name ? (
                    <Check className="size-3.5 text-primary" />
                  ) : (
                    <LayoutGrid className="size-3.5 text-muted-foreground" />
                  )}
                  <span className="min-w-0 flex-1 break-words leading-4">{group.label}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">{group.count}</span>
                </Button>
              ))}
            </div>
          </section>
        )}

        {!normalized && activeMenu === null && shortcuts.length > 0 && (
          <section className="mb-5">
            <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase text-muted-foreground">
              {favoritePages.length ? (
                <Star className="size-3.5 text-brand" />
              ) : (
                <Clock3 className="size-3.5" />
              )}
              {favoritePages.length ? "Favorites" : "Recent"}
            </div>
            <div className="space-y-1">
              {shortcuts.map((page) => (
                <TaskRow
                  key={page.built}
                  page={page}
                  icon={section.icon}
                  favorite={favorites.includes(page.built ?? "")}
                  onFavorite={toggleFavorite}
                  onVisit={visit}
                />
              ))}
            </div>
          </section>
        )}

        <div className="mb-2 flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase text-muted-foreground">
            {normalized ? "Search results" : (activeMenu ?? "All tasks")}
          </p>
          <span role="status" className="text-[10px] text-muted-foreground">
            {visible.length} tasks
          </span>
        </div>
        <div id="navigator-tasks" className="divide-y">
          {visible.map((page) => (
            <TaskRow
              key={`${page.menu}-${page.name}`}
              page={page}
              icon={section.icon}
              favorite={favorites.includes(page.built ?? "")}
              onFavorite={toggleFavorite}
              onVisit={visit}
            />
          ))}
          {visible.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No matching pages found.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function TaskRow({
  page,
  icon: Icon,
  favorite,
  onFavorite,
  onVisit,
}: {
  page: { name: string; menu: string; built?: string };
  icon: LucideIcon;
  favorite: boolean;
  onFavorite: (path: string) => void;
  onVisit: (path: string) => void;
}) {
  if (!page.built) return null;
  return (
    <div className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-1">
      <Link
        to={page.built}
        onClick={() => onVisit(page.built ?? "")}
        className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-brand-soft"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-semibold text-foreground">
            {page.name}
          </span>
          <span className="block text-[10px] text-muted-foreground">{page.menu}</span>
        </span>
        <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => onFavorite(page.built ?? "")}
        className="size-11 shrink-0 rounded-full text-muted-foreground hover:bg-muted hover:text-brand"
        title={favorite ? "Remove favorite" : "Add favorite"}
        aria-pressed={favorite}
        aria-label={
          favorite ? `Remove ${page.name} from favorites` : `Add ${page.name} to favorites`
        }
      >
        <Star className={`size-4 ${favorite ? "fill-brand text-brand" : ""}`} />
      </Button>
    </div>
  );
}

"use client";

import {
  Album,
  Clock3,
  Heart,
  Home as HomeIcon,
  ImagePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Upload,
} from "lucide-react";
import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import type { AppSection } from "@/lib/app-types";
import type { Couple, User } from "@/lib/entities";
import { cn } from "@/lib/utils";

export function AppShell({
  activeSection,
  setActiveSection,
  onUpload,
  couple,
  users,
  currentUserId,
  onOpenProfile,
  headerActions,
  children,
}: {
  activeSection: AppSection;
  setActiveSection: (section: AppSection) => void;
  onUpload: (files: FileList | null) => void;
  couple: Couple;
  users: User[];
  currentUserId: string;
  onOpenProfile: () => void;
  headerActions?: ReactNode;
  children: ReactNode;
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const currentUser =
    users.find((user) => user.id === currentUserId) ?? users[0] ?? null;

  const uploadInput = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const sections = [
    ["dashboard", "Home", HomeIcon],
    ["media", "Review", ImagePlus],
    ["albums", "Albums", Album],
    ["memories", "Memories", Heart],
    ["timeline", "Timeline", Clock3],
  ] as const;
  function navigate(section: AppSection) {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: "instant" });
    contentRef.current?.focus({ preventScroll: true });
  }

  return (
    <main className="app-shell min-h-dvh bg-[#fbfaf8] text-[#202124]">
      <input
        ref={uploadInput}
        type="file"
        multiple
        accept="image/*,video/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Upload media"
        onChange={(event) => {
          onUpload(event.target.files);
          event.currentTarget.value = "";
        }}
      />

      <div
        className={cn(
          "grid min-h-screen",
          sidebarCollapsed
            ? "lg:grid-cols-[80px_minmax(0,1fr)]"
            : "lg:grid-cols-[280px_minmax(0,1fr)] max-[1300px]:lg:grid-cols-[240px_minmax(0,1fr)]",
        )}
      >
        <aside
          id="desktop-sidebar"
          className={cn(
            "hidden h-screen lg:flex max-h-screen flex-col border-r border-[#e6e0d8] bg-white lg:sticky lg:top-0 relative",
            sidebarCollapsed ? "p-3" : "p-5 max-[1300px]:p-4",
          )}
        >
          <button
            type="button"
            onClick={() => setSidebarCollapsed((value) => !value)}
            aria-label={
              sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!sidebarCollapsed}
            aria-controls="desktop-sidebar"
            className="mb-3 flex p-1 shrink-0 items-center justify-center self-end rounded-md text-[#6b7177] bg-[#fbfaf8] hover:bg-[#f4f1ec] absolute right-0 top-2 translate-1/2"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen size={20} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={20} aria-hidden="true" />
            )}
          </button>
          <div>
            <div
              className={cn(
                "flex items-center gap-3",
                sidebarCollapsed && "justify-center",
              )}
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-md bg-[#ef6f5e] text-white max-[1300px]:h-10 max-[1300px]:w-10">
                <Heart size={20} fill="currentColor" aria-hidden="true" />
              </div>
              <div className={sidebarCollapsed ? "hidden" : undefined}>
                <p className="text-sm font-medium text-[#6b7177]">Mems</p>
                <h1 className="text-xl font-semibold tracking-normal max-[1300px]:text-lg">
                  {couple.displayName || "Mems"}
                </h1>
              </div>
            </div>

            <nav className="mt-8 space-y-2 max-[1300px]:mt-6">
              {[
                ["dashboard", "Dashboard", HomeIcon],
                ["media", "Media voting", ImagePlus],
                ["albums", "Albums", Album],
                ["memories", "Memories", Heart],
                ["timeline", "Timeline", Clock3],
              ].map(([id, label, Icon]) => {
                const DisplayIcon = Icon as typeof HomeIcon;
                return (
                  <button
                    key={id as string}
                    type="button"
                    onClick={() => navigate(id as AppSection)}
                    aria-label={label as string}
                    title={sidebarCollapsed ? (label as string) : undefined}
                    aria-current={activeSection === id ? "page" : undefined}
                    className={cn(
                      "flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-semibold transition max-[1300px]:h-10 max-[1300px]:gap-2 max-[1300px]:text-[13px]",
                      sidebarCollapsed && "justify-center px-0",
                      activeSection === id
                        ? "bg-[#fff1ec] text-[#b84f3f]"
                        : "text-[#5f666d] hover:bg-[#f4f1ec] hover:text-[#202124]",
                    )}
                  >
                    <DisplayIcon size={18} aria-hidden="true" />
                    {!sidebarCollapsed && (label as string)}
                  </button>
                );
              })}
            </nav>

            <div
              className={cn(
                "mt-8 rounded-md bg-[#202124] p-4 text-white max-[1300px]:mt-6 max-[1300px]:p-3",
                sidebarCollapsed && "hidden",
              )}
            >
              <p className="text-sm font-semibold">Shared with</p>
              <div className="mt-1 flex -space-x-2">
                {users.map((user) =>
                  user.avatarUrl?.trim() ? (
                    <Image
                      key={user.id}
                      src={user.avatarUrl.trim()}
                      alt={user.name}
                      width={40}
                      height={40}
                      className="h-10 w-10 rounded-full border-2 border-[#202124] object-cover"
                    />
                  ) : (
                    <div
                      key={user.id}
                      className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#202124] bg-[#ef6f5e] text-xs font-bold"
                    >
                      {user.name.slice(0, 1).toUpperCase()}
                    </div>
                  ),
                )}
                {!users.length && (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#202124] bg-[#ef6f5e] text-sm font-bold">
                    M
                  </div>
                )}
              </div>
              <p className="mt-1 text-xs leading-4 text-white/70">
                Partners manage everything. Guests can vote and comment when
                invited.
              </p>
            </div>
          </div>

          <div className="mt-auto border-t border-[#e6e0d8] pt-4">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Profile settings"
              title={sidebarCollapsed ? "Profile settings" : undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-md p-2 text-left transition hover:bg-[#f4f1ec]",
                sidebarCollapsed && "justify-center",
              )}
            >
              {currentUser?.avatarUrl?.trim() ? (
                <Image
                  src={currentUser.avatarUrl.trim()}
                  alt={currentUser.name}
                  width={40}
                  height={40}
                  className="h-10 w-10 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ef6f5e] text-sm font-bold text-white">
                  {(currentUser?.name ?? "M").slice(0, 1).toUpperCase()}
                </div>
              )}
              <div
                className={cn("min-w-0 flex-1", sidebarCollapsed && "hidden")}
              >
                <p className="truncate text-sm font-semibold">
                  {currentUser?.name ?? "Mems user"}
                </p>
                <p className="truncate text-xs text-[#6b7177]">
                  {currentUser?.email ?? ""}
                </p>
              </div>
              <Settings
                size={16}
                className={cn(
                  "shrink-0 text-[#6b7177]",
                  sidebarCollapsed && "hidden",
                )}
                aria-hidden="true"
              />
            </button>
            <div className="mt-3">
              <button
                type="button"
                onClick={() => uploadInput.current?.click()}
                aria-label="Upload media"
                title={sidebarCollapsed ? "Upload media" : undefined}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[#d8d0c6] text-sm font-semibold text-[#1f7a7a] transition hover:bg-[#e3f1ed]"
              >
                <Upload size={16} aria-hidden="true" />
                {!sidebarCollapsed && "Upload media"}
              </button>
            </div>
          </div>
        </aside>

        <header className="mobile-app-header lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <Heart
              size={22}
              className="shrink-0 text-[#ef6f5e]"
              fill="currentColor"
              aria-hidden="true"
            />
            <span className="truncate font-semibold">
              {couple.displayName || "Mems"}
            </span>
          </div>
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Profile settings"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-[#fff1ec] text-[#b84f3f]"
            >
              <Settings size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => uploadInput.current?.click()}
              aria-label="Upload media"
              title="Upload media"
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#6b7177]"
            >
              <Upload size={20} aria-hidden="true" />
            </button>
          </div>
        </header>
        <section
          ref={contentRef}
          tabIndex={-1}
          className="app-content min-w-0 outline-none p-4 lg:p-8 max-[1300px]:lg:p-5"
        >
          {activeSection !== "media" && (
            <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm font-medium text-[#6b7177]">
                  Couple workspace
                </p>
                <h2 className="text-3xl font-semibold tracking-normal max-[1300px]:text-2xl">
                  {activeSection === "dashboard" && "Dashboard"}
                  {activeSection === "albums" && "Albums"}
                  {activeSection === "memories" && "Memories"}
                  {activeSection === "timeline" && "Timeline"}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {headerActions}
                <label className="hidden lg:inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#1f7a7a] px-4 text-sm font-semibold text-white shadow-sm max-[1300px]:h-10 max-[1300px]:px-3">
                  <Upload size={17} aria-hidden="true" />
                  Upload media
                  <input
                    className="sr-only"
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={(event) => onUpload(event.target.files)}
                  />
                </label>
              </div>
            </header>
          )}

          {children}
        </section>
      </div>

      <nav aria-label="Main navigation" className="mobile-tab-bar lg:hidden">
        {sections.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => navigate(id)}
            aria-current={activeSection === id ? "page" : undefined}
            className={cn(
              "flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-2 text-[10px] font-semibold transition",
              activeSection === id
                ? "bg-[#fff1ec] text-[#b84f3f]"
                : "text-[#6b7177]",
            )}
          >
            <Icon size={21} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}

import { useState, useEffect, useRef, Fragment } from "react"
import type { NextPage } from "next"
import { loginState, workspacestate } from "@/state"
import { themeState } from "@/state/theme"
import { useRecoilState } from "recoil"
import { Menu, Listbox, Dialog, Transition } from "@headlessui/react"
import { useRouter } from "next/router"
import { clearMe } from "@/lib/me"
import ThemeToggle from "./ThemeToggle";
import { createPortal } from "react-dom";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import { 
  Home07Icon,
  Comment01Icon,
  Task01Icon,
  File02Icon,
  Calendar01Icon,
  UserMultipleIcon,
  UserIcon,
  Agreement01Icon,
  Settings01Icon,
  Sun03Icon,
  Moon02Icon,
  Beach02Icon,
  UserShield01Icon,
  SparklesIcon,
  UserGroupIcon,
  Briefcase01Icon,
  JobSearchIcon,
} from "@hugeicons/core-free-icons"
import {
  IconStar,
  IconSparkles,
  IconBriefcase,
  IconTarget,
  IconAlertTriangle,
  IconCalendarWeekFilled,
  IconSpeakerphone,
  IconFile,
  IconFolder,
  IconBox,
  IconId,
  IconTools,
  IconTag,
  IconPin,
  IconBell,
  IconLock,
  IconCoffee,
  IconSchool,
  IconPlus,
  IconX,
} from "@tabler/icons-react"
import axios from "axios"
import clsx from "clsx"
import Parser from "rss-parser"
import ReactMarkdown from "react-markdown";
import packageJson from "../package.json";

const ChangelogContent: React.FC<{ workspaceId: number }> = ({ workspaceId }) => {
  const [entries, setEntries] = useState<
    { title: string; pubDate: string; content: string }[]
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/changelog')
      .then(res => res.json())
      .then(data => {
        setEntries(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [workspaceId]);

  if (loading) return <p className="text-sm text-zinc-500">Loading...</p>;
  if (!entries.length) return <p className="text-sm text-zinc-500">No entries found.</p>;

  return (
    <div className="space-y-6">
      {entries.map((entry, idx) => (
        <div 
          key={idx}
          className={clsx(
            "pb-6",
            idx < entries.length - 1 && "border-b border-zinc-200 dark:border-zinc-700"
          )}
        >
          <a
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-primary hover:underline"
          >
            {entry.title}
          </a>
          <div className="text-xs text-zinc-400 mt-1 mb-3">{entry.pubDate}</div>
          <div className="text-sm text-zinc-700 dark:text-zinc-300 prose prose-sm dark:prose-invert max-w-none prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-headings:my-2">
            <ReactMarkdown>{entry.content}</ReactMarkdown>
          </div>
        </div>
      ))}
    </div>
  );
};

const SidebarTooltip: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });

  const updatePosition = () => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    setPosition({
      top: rect.top + rect.height / 2,
      left: rect.right + 8,
    });
  };

  useEffect(() => {
    if (!visible) return;
    updatePosition();
    const handleScroll = () => updatePosition();
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);
    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [visible]);

  const handleMouseEnter = () => {
    updatePosition();
    setVisible(true);
  };

  const handleMouseLeave = () => {
    setVisible(false);
  };

  const portalTarget = typeof document !== "undefined" ? document.body : null;

  return (
    <div
      ref={anchorRef}
      className="relative flex justify-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {children}
      {visible && portalTarget
        ? createPortal(
            <div
              className="fixed z-[9999] pointer-events-none"
              style={{ left: position.left, top: position.top }}
              role="tooltip"
            >
              <div className="relative -translate-y-1/2">
                <div className="px-3 py-1.5 bg-primary text-white text-sm rounded-lg whitespace-nowrap shadow-lg">
                  {label}
                </div>
                <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-primary"></div>
              </div>
            </div>,
            portalTarget
          )
        : null}
    </div>
  );
};

const Sidebar: NextPage = () => {
  const [login, setLogin] = useRecoilState(loginState)
  const [workspace, setWorkspace] = useRecoilState(workspacestate)
  const [theme, setTheme] = useRecoilState(themeState)
  const [showCopyright, setShowCopyright] = useState(false);
  const [showChangelog, setShowChangelog] = useState(false);
  const [changelog, setChangelog] = useState<{ title: string, pubDate: string, content: string }[]>([]);
  const [alliesEnabled, setAlliesEnabled] = useState(false);
  const [policiesEnabled, setPoliciesEnabled] = useState(false);
  const [recommendationsEnabled, setRecommendationsEnabled] = useState(false);
  const [moderationEnabled, setModerationEnabled] = useState(false);
  const [applicationsEnabled, setApplicationsEnabled] = useState(false);
  const [pendingPolicyCount, setPendingPolicyCount] = useState(0);
  const [pendingNoticesCount, setPendingNoticesCount] = useState(0);
  const router = useRouter()

  const ICON_OPTIONS: { key: string; Icon: any }[] = [
    { key: "star", Icon: IconStar },
    { key: "sparkles", Icon: IconSparkles },
    { key: "briefcase", Icon: IconBriefcase },
    { key: "target", Icon: IconTarget },
    { key: "alert", Icon: IconAlertTriangle },
    { key: "calendar", Icon: IconCalendarWeekFilled },
    { key: "speakerphone", Icon: IconSpeakerphone },
    { key: "file", Icon: IconFile },
    { key: "folder", Icon: IconFolder },
    { key: "box", Icon: IconBox },
    { key: "id", Icon: IconId },
    { key: "tools", Icon: IconTools },
    { key: "tag", Icon: IconTag },
    { key: "pin", Icon: IconPin },
    { key: "bell", Icon: IconBell },
    { key: "lock", Icon: IconLock },
    { key: "coffee", Icon: IconCoffee },
    { key: "school", Icon: IconSchool },
  ];

  const renderIcon = (key: string, className = "w-4 h-4") => {
    const found = ICON_OPTIONS.find((i) => i.key === key);
    if (!found) return null;
    const C = found.Icon;
    return <C className={className} />;
  };

  // Define section categories with their sub-pages
  type SectionConfig = {
    name: string;
    icon: IconSvgElement | React.ElementType;
    accessible?: boolean;
    href?: string;
    matchPaths?: string[];
  };

  const getSections = (): SectionConfig[] => {
    if (!workspace?.groupId) return [];
    
    const hasNoticesPermission = (workspace.yourPermission?.includes("create_notices") ||
      workspace.yourPermission?.includes("approve_notices") ||
      workspace.yourPermission?.includes("manage_notices")
    );
    const docsEnabled = workspace.settings?.guidesEnabled ?? true;
    const hasRecommendationsPermission = workspace.settings?.recommendationsEnabled && (workspace.yourPermission?.includes("view_recommendations") || workspace.isAdmin);
    const hasViewMembersPermission = workspace.yourPermission?.includes("view_members");
    const hasViewDirectoryPermission = workspace.yourPermission?.includes("view_directory");
    const hasApplicationsPermission = applicationsEnabled && (workspace.yourPermission?.includes("applications.view") || workspace.isAdmin);
    const showStaffSection = hasViewMembersPermission || hasViewDirectoryPermission || hasNoticesPermission || hasRecommendationsPermission || hasApplicationsPermission;
    const staffHref = hasViewMembersPermission 
      ? `/workspace/${workspace.groupId}/views` 
      : hasViewDirectoryPermission
        ? `/workspace/${workspace.groupId}/directory`
      : hasNoticesPermission
        ? `/workspace/${workspace.groupId}/notices`
        : hasRecommendationsPermission
          ? `/workspace/${workspace.groupId}/recommendations`
          : `/workspace/${workspace.groupId}/applications`;
    
    return [
    { 
      name: "Home", 
      href: `/workspace/${workspace.groupId}`, 
      icon: Home07Icon,
    },
    { 
      name: "Activity", 
      href: `/workspace/${workspace.groupId}/activity`,
      icon: Task01Icon,
      accessible: true,
      matchPaths: [
        `/workspace/${workspace.groupId}/activity`,
        `/workspace/${workspace.groupId}/leaderboard`,
        `/workspace/${workspace.groupId}/quotas`,
      ]
    },
    { 
      name: "Sessions", 
      href: `/workspace/${workspace.groupId}/sessions`,
      icon: Calendar01Icon,
      accessible: true,
	},
    ...(docsEnabled ? [{ 
      name: "Docs", 
      href: `/workspace/${workspace.groupId}/docs`, 
      icon: File02Icon,
      accessible: true,
      matchPaths: [
        `/workspace/${workspace.groupId}/docs`,
        ...(!policiesEnabled ? [] : [`/workspace/${workspace.groupId}/policies`]),
      ]
    }] : policiesEnabled ? [{ 
      name: "Docs", 
      href: `/workspace/${workspace.groupId}/policies`, 
      icon: File02Icon,
      accessible: true,
      matchPaths: [
        `/workspace/${workspace.groupId}/policies`,
      ]
    }] : []),
    {
      name: "Team",
      href: `/workspace/${workspace.groupId}/team/announcements`,
      icon: UserGroupIcon,
      accessible: true,
      // Wall and Alliances are grouped under Team now
      matchPaths: [`/workspace/${workspace.groupId}/team`, `/workspace/${workspace.groupId}/wall`, `/workspace/${workspace.groupId}/alliances`],
    },
    ...(showStaffSection ? [{ 
      name: "Staff", 
      href: staffHref,
      icon: UserIcon, 
      accessible: true,
      matchPaths: [
        `/workspace/${workspace.groupId}/views`,
        `/workspace/${workspace.groupId}/directory`,
        `/workspace/${workspace.groupId}/notices`,
        `/workspace/${workspace.groupId}/recommendations`,
        `/workspace/${workspace.groupId}/applications`,
        `/workspace/${workspace.groupId}/departments`,
      ]
    }] : []),
    ...((workspace.settings as any)?.staffingEnabled !== false ? [{
      name: "Staffing",
      href: `/workspace/${workspace.groupId}/staffing`,
      icon: JobSearchIcon,
      accessible: true,
      matchPaths: [`/workspace/${workspace.groupId}/staffing`],
    }] : []),
    {
      name: "HR",
      href: `/workspace/${workspace.groupId}/hr`,
      icon: Briefcase01Icon,
      accessible: true,
      // Moderation lives inside HR now
      matchPaths: [`/workspace/${workspace.groupId}/hr`, `/workspace/${workspace.groupId}/moderation`],
    },
  ];
  };

  const sections = getSections();

  // Load the code for every section in the background once the workspace is idle,
  // so clicking around the sidebar opens pages instantly.
  const sectionHrefs = sections.map((sec: any) => sec.href).filter(Boolean).join("|");
  useEffect(() => {
    if (!workspace.groupId) return;
    const run = () => sectionHrefs.split("|").forEach((h) => h && router.prefetch(h).catch(() => {}));
    const w = window as any;
    const handle = w.requestIdleCallback ? w.requestIdleCallback(run, { timeout: 3000 }) : setTimeout(run, 1500);
    return () => (w.cancelIdleCallback ? w.cancelIdleCallback(handle) : clearTimeout(handle));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionHrefs, workspace.groupId]);

  // Keep pages array for backward compatibility
  const pages: {
    name: string
    href: string
    icon: IconSvgElement | React.ElementType
    accessible?: boolean
  }[] = [
    { name: "Home", href: `/workspace/${workspace.groupId}`, icon: Home07Icon },
    { name: "Wall", href: `/workspace/${workspace.groupId}/wall`, icon: Comment01Icon, accessible: workspace.yourPermission.includes("view_wall") },
    { name: "Activity", href: `/workspace/${workspace.groupId}/activity`, icon: Task01Icon, accessible: true },
    {
      name: "Notices",
      href: `/workspace/${workspace.groupId}/notices`,
      icon: Beach02Icon,
      accessible: true,
    },
    ...(alliesEnabled ? [{
      name: "Alliances",
      href: `/workspace/${workspace.groupId}/alliances`,
      icon: Agreement01Icon,
      accessible: true,
    }] : []),
    {
      name: "Sessions",
      href: `/workspace/${workspace.groupId}/sessions`,
      icon: Calendar01Icon,
      accessible: true,
    },
    { name: "Staff", href: `/workspace/${workspace.groupId}/views`, icon: UserMultipleIcon, accessible: workspace.yourPermission.includes("view_members") },
    {
		name: "Docs", 
		href: `/workspace/${workspace.groupId}/docs`, 
		icon: File02Icon, 
		accessible: true 
	},
    ...(policiesEnabled ? [{ name: "Policies", href: `/workspace/${workspace.groupId}/policies`, icon: UserShield01Icon, accessible: true }] : []),
  ];

  const settingsAccessible = ["admin", "workspace_customisation", "reset_activity", "manage_features", "manage_apikeys", "view_audit_logs"].some(perm => workspace.yourPermission.includes(perm));
  const settingsHref = `/workspace/${workspace.groupId}/settings`;
  const isSettingsActive = router.asPath === settingsHref || router.asPath.startsWith(`${settingsHref}/`);

  const scrollToTop = () => {
    const mainContent = document.getElementById('main-content-scroll');
    if (mainContent) {
      mainContent.scrollTo({ top: 0, behavior: 'instant' });
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const gotopage = (page: string) => {
    router.push(page, undefined, { scroll: false }).then(() => {
      scrollToTop();
    });
  }

  const logout = async () => {
    await axios.post("/api/auth/logout")
    clearMe()
    setLogin({
      userId: 1,
      username: "",
      displayname: "",
      canMakeWorkspace: false,
      thumbnail: "",
      workspaces: [],
      isOwner: false,
    })
    router.push("/login")
  }

  const toggleTheme = () => {
    const newTheme = theme === "dark" ? "light" : "dark"
    setTheme(newTheme)
    if (typeof window !== "undefined") {
      localStorage.setItem("theme", newTheme)
    }
  }

  useEffect(() => {
    if (showChangelog && changelog.length === 0) {
      fetch('/api/changelog')
        .then(res => res.json())
        .then(items => setChangelog(items));
    }
  }, [showChangelog, changelog.length]);

  // Feature switches come with the workspace data, so no extra request is needed

  useEffect(() => {

    const st: any = workspace.settings || {};

    setAlliesEnabled(!!st.alliesEnabled);

    setRecommendationsEnabled(!!st.recommendationsEnabled);

    setPoliciesEnabled(!!st.policiesEnabled);

    setModerationEnabled(!!st.moderationEnabled);

    setApplicationsEnabled(!!st.applicationsEnabled);

  }, [workspace.settings]);

  useEffect(() => {
    if (policiesEnabled) {
      fetch(`/api/workspace/${workspace.groupId}/policies/pending`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            setPendingPolicyCount(data.count);
          }
        })
        .catch(() => setPendingPolicyCount(0));
    }
  }, [workspace.groupId, policiesEnabled]);

  useEffect(() => {
    const handleRouteChange = () => {
      scrollToTop();
    };

    router.events.on('routeChangeComplete', handleRouteChange);

    return () => {
      router.events.off('routeChangeComplete', handleRouteChange);
    };
  }, [router.events]);

  return (
    <div className="hidden md:flex h-full flex-row">
      <aside
        className={clsx(
          "h-full flex flex-col pointer-events-auto",
          "bg-white dark:bg-zinc-950 border-r border-zinc-200/80 dark:border-zinc-800/80",
          "w-[60px] min-w-[60px]",
        )}
      >
        <div className="h-full flex flex-col py-2 gap-1 overflow-visible">
          <nav className="flex-1 space-y-0.5 flex flex-col items-center overflow-y-auto overflow-x-clip min-h-0 py-1 scrollbar-hide">
            {sections.map((section) => {
              if (section.accessible === undefined || section.accessible) {
                const isActive = section.matchPaths
                  ? section.matchPaths.some(path => router.asPath.startsWith(path))
                  : (section.href && router.asPath === section.href.replace("[id]", workspace.groupId.toString()));
                const isHugeIcon = Array.isArray(section.icon);
                return (
                  <SidebarTooltip key={section.name} label={section.name}>
                    <div className="relative">
                      <button
                        onClick={(e) => {
                          if (section.href) {
                            if (e.ctrlKey || e.metaKey || e.shiftKey) {
                              window.open(section.href, '_blank');
                            } else {
                              gotopage(section.href);
                            }
                          }
                        }}
                        className={clsx(
                          "relative rounded-lg flex items-center justify-center w-10 h-10",
                          isActive
                            ? "bg-primary/10 text-primary"
                            : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80",
                        )}
                        aria-label={section.name}
                        aria-current={isActive ? "page" : undefined}
                      >
                        {isActive && <span aria-hidden className="absolute -left-[10px] top-2 bottom-2 w-[3px] rounded-r-full bg-primary" />}
                        {isHugeIcon ? (
                          <HugeiconsIcon icon={section.icon as IconSvgElement} className="w-5 h-5" strokeWidth={1.5} />
                        ) : (
                          (() => { const IconComponent = section.icon as React.ElementType; return <IconComponent className="w-5 h-5" />; })()
                        )}
                      </button>
                      {section.name === "Docs" && pendingPolicyCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 bg-red-500 text-white text-[9px] font-semibold rounded-full ring-2 ring-white dark:ring-zinc-950 flex items-center justify-center pointer-events-none">
                          {pendingPolicyCount > 9 ? '9+' : pendingPolicyCount}
                        </span>
                      )}
                      {section.name === "Staff" && pendingNoticesCount > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 bg-red-500 text-white text-[9px] font-semibold rounded-full ring-2 ring-white dark:ring-zinc-950 flex items-center justify-center pointer-events-none">
                          {pendingNoticesCount > 9 ? '9+' : pendingNoticesCount}
                        </span>
                      )}
                    </div>
                  </SidebarTooltip>
                );
              }
              return null;
            })}
          </nav>
          <div className="flex flex-col items-center gap-1 flex-shrink-0">
            <SidebarTooltip label="Toggle Theme">
              <div className="rounded-lg flex items-center justify-center w-10 h-10">
                <ThemeToggle />
              </div>
            </SidebarTooltip>
            {settingsAccessible && (
              <SidebarTooltip label="Settings">
                <button
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey) {
                      window.open(settingsHref, '_blank');
                    } else {
                      gotopage(settingsHref);
                    }
                  }}
                  className={clsx(
                    "rounded-lg flex items-center justify-center w-10 h-10",
                    isSettingsActive
                      ? "bg-primary/10 text-primary"
                      : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800/80",
                  )}
                >
                  <HugeiconsIcon icon={Settings01Icon} className="w-5 h-5" strokeWidth={1.5} />
                </button>
              </SidebarTooltip>
            )}
          </div>
        </div>
      </aside>

      {/* Dialogs */}
      <Dialog
        open={showCopyright}
        onClose={() => setShowCopyright(false)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/30" aria-hidden="true" />

        <div className="fixed inset-0 flex items-center justify-center p-4">
          <Dialog.Panel className="mx-auto max-w-sm rounded-lg bg-white dark:bg-zinc-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <Dialog.Title className="text-lg font-medium text-zinc-900 dark:text-white">
                Copyright Notices
              </Dialog.Title>
              <button
                onClick={() => setShowCopyright(false)}
                className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700"
              >
                <IconX className="w-5 h-5 text-zinc-500" />
              </button>
            </div>

            <div className="space-y-4">

              <div>
                <h3 className="text-sm font-medium text-zinc-900 dark:text-white mb-1">
                  Crewbase features, enhancements, and modifications:
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Copyright © 2026 Crewbase. Licensed under GPL-3.0.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-medium text-zinc-900 dark:text-white mb-1">
                  Firefli features, enhancements, and modifications:
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Copyright © 2026 Firefli. All rights reserved.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-medium text-zinc-900 dark:text-white mb-1">
                  Orbit features, enhancements, and modifications:
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Copyright © 2026 Planetary. All rights reserved.
                </p>
              </div>

              <div>
                <h3 className="text-sm font-medium text-zinc-900 dark:text-white mb-1">
                  Original Tovy features and code:
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Copyright © 2022 Tovy. All rights reserved.
                </p>
              </div>
            </div>
          </Dialog.Panel>
        </div>
      </Dialog>

      <Dialog
        open={showChangelog}
        onClose={() => setShowChangelog(false)}
        className="relative z-50"
      >
        <div className="fixed inset-0 bg-black/30" aria-hidden="true" />
        <div className="fixed inset-0 flex items-center justify-center p-4">
          <Dialog.Panel className="mx-auto max-w-lg rounded-lg bg-white dark:bg-zinc-800 p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <Dialog.Title className="text-lg font-medium text-zinc-900 dark:text-white">
                Changelog
              </Dialog.Title>
              <button
                onClick={() => setShowChangelog(false)}
                className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-700">
                <IconX className="w-5 h-5 text-zinc-500" />
              </button>
            </div>
            <div className="space-y-6 max-h-96 overflow-y-auto">
              {changelog.length === 0 && <p className="text-sm text-zinc-500">Loading...</p>}
              {changelog.map((entry, idx) => (
                <div 
                  key={idx}
                  className={clsx(
                    "pb-6",
                    idx < changelog.length - 1 && "border-b border-zinc-200 dark:border-zinc-700"
                  )}
                >
                  <a target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
                    {entry.title}
                  </a>
                  <div className="text-xs text-zinc-400 mt-1 mb-3">{entry.pubDate}</div>
                  <div className="text-sm text-zinc-700 dark:text-zinc-300 prose prose-sm dark:prose-invert max-w-none prose-p:my-2 prose-ul:my-2 prose-ol:my-2 prose-headings:my-2">
                    <ReactMarkdown>{entry.content}</ReactMarkdown>
                  </div>
                </div>
              ))}
            </div>
          </Dialog.Panel>
        </div>
      </Dialog>
    </div>
  )
}

export default Sidebar

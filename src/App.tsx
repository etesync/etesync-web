// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { useSelector } from "react-redux";
import { BrowserRouter } from "react-router-dom";
import { CircleAlertIcon, MenuIcon, RefreshCwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import ConfirmationDialog from "./widgets/ConfirmationDialog";
import { startActivity, useActivity } from "./activity";
import { List, ListItem } from "./widgets/List";
import ErrorBoundary from "./components/ErrorBoundary";
import SideMenu from "./SideMenu";
import { RouteResolver } from "./routes";

import type * as store from "./store";
import * as actions from "./store/actions";

import { useCredentials } from "./credentials";
import { SyncManager } from "./sync/SyncManager";
import MainRouter from "./MainRouter";
import { useAppDispatch } from "./store";

export const routeResolver = new RouteResolver({
  home: "",
  pim: {
    contacts: {
      _id: {
        _base: ":itemUid",
        edit: {
          contact: "contact",
          group: "group",
        },
        log: "log",
      },
      new: {
        contact: "contact",
        group: "group",
      },
    },
    events: {
      _id: {
        _base: ":itemUid",
        edit: "edit",
        duplicate: "duplicate",
        log: "log",
      },
      new: "new",
    },
    tasks: {
      _id: {
        _base: ":itemUid",
        edit: "edit",
        log: "log",
      },
      new: "new",
    },
  },
  collections: {
    _id: {
      _base: ":colUid",
      edit: "edit",
      items: {
        _id: {
          _base: ":itemUid",
        },
      },
      entries: {
        _id: {
          _base: ":entryUid",
        },
      },
      members: {},
    },
    invitations: {
      incoming: {},
      outgoing: {},
    },
    new: "new",
    import: "import",
  },
  login: {},
  signup: {},
  wizard: {},
  settings: {},
  debug: {},
});

export default function App() {
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [errorsDialog, setErrorsDialog] = React.useState(false);
  const dispatch = useAppDispatch();
  const etebase = useCredentials();
  const darkModeUserSelection = useSelector((state: store.StoreState) => state.settings.darkModeUserSelection);
  const fetchCount = useSelector((state: store.StoreState) => state.fetchCount);
  const errors = useSelector((state: store.StoreState) => state.errors);

  function shouldBeDark(userSelection: string, browserPreference: boolean): boolean {
    if (userSelection === "auto") {
      return browserPreference;
    } else if (userSelection === "dark") {
      return true;
    }
    return false;
  }

  const [darkModeBrowserPreference, setDarkModeBrowserPreference] = React.useState(
    Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches)
  );
  const handleBrowserDarkModePreferenceChange = React.useCallback((e: MediaQueryListEvent) => {
    setDarkModeBrowserPreference(e.matches);
  }, []);
  React.useEffect(() => {
    window
      .matchMedia?.("(prefers-color-scheme: dark)")
      .addEventListener("change", handleBrowserDarkModePreferenceChange);
    return () => {
      window
        .matchMedia?.("(prefers-color-scheme: dark)")
        .removeEventListener("change", handleBrowserDarkModePreferenceChange);
    };
  }, [handleBrowserDarkModePreferenceChange]);

  const [darkMode, setDarkMode] = React.useState(() => shouldBeDark(darkModeUserSelection, darkModeBrowserPreference));
  React.useEffect(() => {
    setDarkMode(shouldBeDark(darkModeUserSelection, darkModeBrowserPreference));
  }, [darkModeUserSelection, darkModeBrowserPreference]);

  async function refresh() {
    const syncManager = SyncManager.getManager(etebase!);
    const activity = startActivity("Syncing");
    const sync = syncManager.sync(false, activity.update);
    dispatch(actions.performSync(sync));
    try {
      await sync;
    } finally {
      activity.done();
    }
  }

  function autoRefresh() {
    if (navigator.onLine && etebase) {
      refresh();
    }
  }

  React.useEffect(() => {
    const interval = 5 * 60 * 1000;
    const id = setInterval(autoRefresh, interval);
    return () => clearInterval(id);
  }, []);

  function toggleDrawer() {
    setDrawerOpen(!drawerOpen);
  }

  function closeDrawer() {
    setDrawerOpen(false);
  }

  const credentials = etebase ?? null;

  const fetching = fetchCount > 0;
  const activity = useActivity();

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  return (
    <BrowserRouter>
      <div className="flex min-h-full flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 bg-header px-2 text-header-foreground shadow-sm">
          <Button
            variant="ghost"
            size="icon"
            className="hover:bg-black/10 hover:text-inherit dark:hover:bg-white/10"
            onClick={toggleDrawer}
            aria-label="Open menu"
            title="Open menu"
          >
            <MenuIcon className="size-5" />
          </Button>
          <div className="min-w-0 flex-1 truncate text-lg font-medium" id="appbar-title" />
          <div
            role="status"
            aria-label="Activity"
            className={cn(
              "hidden max-w-64 items-center gap-2 truncate rounded-full bg-black/10 px-3 py-1 text-xs font-medium sm:flex dark:bg-white/10",
              !activity && "sm:hidden"
            )}
          >
            {activity && (
              <>
                <span className="relative flex size-2 shrink-0">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-current" />
                </span>
                <span className="truncate">{activity}</span>
              </>
            )}
          </div>
          <div
            className="flex items-center [&_button:hover]:bg-black/10 dark:[&_button:hover]:bg-white/10"
            id="appbar-buttons"
          >
            {errors.size > 0 && (
              <Button
                variant="ghost"
                size="icon"
                className="relative hover:text-inherit"
                onClick={() => setErrorsDialog(true)}
                title="Errors"
                aria-label="Errors"
              >
                <CircleAlertIcon className="size-5" />
                <span className="absolute top-0.5 right-0.5 flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] leading-4 text-white">
                  {errors.size}
                </span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="hover:text-inherit"
              disabled={!credentials || fetching}
              onClick={refresh}
              title={activity ?? "Refresh"}
              aria-label="Refresh"
            >
              <RefreshCwIcon className={cn("size-5", (fetching || activity) && "animate-spin")} />
            </Button>
          </div>
        </header>
        <ConfirmationDialog
          title="Sync Errors"
          open={errorsDialog}
          labelOk="OK"
          onCancel={() => setErrorsDialog(false)}
          onOk={() => setErrorsDialog(false)}
        >
          <p className="mb-2 font-medium">Please contact developers if any of the errors below persist.</p>
          <List className="max-h-80 overflow-y-auto">
            {errors.map((error, index) => (
              <ListItem
                key={index}
                onClick={() => (window as any).navigator.clipboard.writeText(`${error.message}\n\n${error.stack}`)}
              >
                {error.message}
              </ListItem>
            ))}
          </List>
        </ConfirmationDialog>

        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="left" className="w-72 gap-0 p-0 sm:max-w-72" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SideMenu onCloseDrawerRequest={closeDrawer} />
          </SheetContent>
        </Sheet>

        <main className="flex flex-1 flex-col">
          <ErrorBoundary>
            <MainRouter />
          </ErrorBoundary>
        </main>
      </div>
    </BrowserRouter>
  );
}

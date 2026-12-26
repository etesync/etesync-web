// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

export function useMediaQuery(query: string) {
  const [matches, setMatches] = React.useState(() => window.matchMedia?.(query).matches ?? false);

  React.useEffect(() => {
    const mql = window.matchMedia?.(query);
    if (!mql) {
      return undefined;
    }
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

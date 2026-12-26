// SPDX-FileCopyrightText: © 2019 EteSync Authors
// SPDX-License-Identifier: GPL-3.0-only

import * as React from "react";

import { Button } from "@/components/ui/button";
import Container from "./Container";

export interface PagePropsType {
  prev?: () => void;
  next?: () => void;
  currentPage: number;
  totalPages: number;
}

export function WizardNavigationBar(props: PagePropsType) {
  const first = props.currentPage === 0;
  const last = props.currentPage === props.totalPages - 1;

  return (
    <div className="mt-auto flex justify-between pt-4">
      <Button variant="outline" disabled={first} onClick={props.prev}>
        Prev
      </Button>
      <Button disabled={!props.next} onClick={props.next}>
        {last ? "Finish" : "Next"}
      </Button>
    </div>
  );
}

interface PropsType {
  pages: ((props: PagePropsType) => React.ReactNode)[];
  onFinish: () => void;
  style?: React.CSSProperties;
}

export default function Wizard(props: PropsType) {
  const [currentPage, setCurrentPage] = React.useState(0);
  const { pages, onFinish, style } = props;

  const Content = pages[currentPage];

  const first = currentPage === 0;
  const last = currentPage === pages.length - 1;
  const prev = !first ? () => setCurrentPage(currentPage - 1) : undefined;
  const next = !last ? () => setCurrentPage(currentPage + 1) : onFinish;

  return <Container style={style}>{Content({ prev, next, currentPage, totalPages: pages.length })}</Container>;
}

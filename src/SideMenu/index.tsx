// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { List, ListItem, ListSubheader, ListDivider } from "../widgets/List";
import {
  BugIcon,
  CodeIcon,
  GlobeIcon,
  HomeIcon,
  ImportIcon,
  LibraryIcon,
  LogOutIcon,
  MailIcon,
  MessageCircleQuestionIcon,
  SettingsIcon,
} from "lucide-react";

import logo from "../images/logo.svg";

import { routeResolver } from "../App";

import { store } from "../store";
import { logout } from "../store/actions";

import * as C from "../constants";
import { useCredentials } from "../credentials";
import { useHistory } from "react-router";

interface PropsType {
  onCloseDrawerRequest: () => void;
}

export default function SideMenu(props: PropsType) {
  const etebase = useCredentials();
  const username = etebase?.user.username ?? C.appName;
  const history = useHistory();

  function logoutDo() {
    store.dispatch(logout(etebase!));
    props.onCloseDrawerRequest();
  }

  let loggedInItems;
  if (etebase) {
    loggedInItems = (
      <React.Fragment>
        <ListItem
          primaryText="Collections"
          leftIcon={<LibraryIcon />}
          onClick={() => {
            props.onCloseDrawerRequest();
            history.push(routeResolver.getRoute("collections"));
          }}
        />
        <ListItem
          primaryText="Invitations"
          leftIcon={<MailIcon />}
          onClick={() => {
            props.onCloseDrawerRequest();
            history.push(routeResolver.getRoute("collections.invitations"));
          }}
        />
        <ListItem
          primaryText="Import & Export"
          leftIcon={<ImportIcon />}
          onClick={() => {
            props.onCloseDrawerRequest();
            history.push(routeResolver.getRoute("collections.import"));
          }}
        />
        <ListItem
          primaryText="Settings"
          leftIcon={<SettingsIcon />}
          onClick={() => {
            props.onCloseDrawerRequest();
            history.push(routeResolver.getRoute("settings"));
          }}
        />
        <ListItem primaryText="Log Out" leftIcon={<LogOutIcon />} onClick={logoutDo} />
      </React.Fragment>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="flex flex-col gap-3 bg-header p-4 text-header-foreground">
        <img alt="App logo" className="size-14" src={logo} />
        <div className="truncate font-medium">{username}</div>
      </div>
      <List>
        <ListItem
          primaryText="Main"
          leftIcon={<HomeIcon />}
          onClick={() => {
            props.onCloseDrawerRequest();
            history.push(routeResolver.getRoute("home"));
          }}
        />
        {loggedInItems}
        <ListDivider />
        <ListSubheader>External Links</ListSubheader>
        <ListItem primaryText="Website" leftIcon={<GlobeIcon />} href={C.homePage} />
        <ListItem primaryText="FAQ" leftIcon={<MessageCircleQuestionIcon />} href={C.faq} />
        <ListItem primaryText="Source Code" leftIcon={<CodeIcon />} href={C.sourceCode} />
        <ListItem primaryText="Report Issue" leftIcon={<BugIcon />} href={C.reportIssue} />
      </List>
    </div>
  );
}

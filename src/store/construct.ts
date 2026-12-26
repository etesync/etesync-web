// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import localforage from "localforage";
import { combineReducers, type Reducer } from "redux";
import { createMigrate, persistReducer, createTransform } from "redux-persist";
import session from "redux-persist/lib/storage/session";

import * as Etebase from "etebase";

import { type List, Map as ImmutableMap } from "immutable";
import {
  type SettingsType,
  fetchCount,
  credentials,
  settingsReducer,
  encryptionKeyReducer,
  errorsReducer,
  messagesReducer,
  syncGeneral,
  syncCollections,
  collections,
  items,
  type SyncGeneralData,
  type SyncCollectionsData,
  type CacheCollectionsData,
  type CacheItemsData,
  type CredentialsData,
  type Message,
} from "./reducers";

export interface StoreState {
  fetchCount: number;
  credentials: CredentialsData;
  settings: SettingsType;
  encryptionKey: { key: string };
  sync: {
    collections: SyncCollectionsData;
    general: SyncGeneralData;
  };
  cache: {
    collections: CacheCollectionsData;
    items: CacheItemsData;
  };
  errors: List<Error>;
  messages: List<Message>;
}

const settingsMigrations = {
  0: (state: any) => {
    return {
      ...state,
      taskSettings: {
        filterBy: null,
        sortBy: "smart",
      },
    };
  },
  // en-gb used to be the default but never took effect, so everyone has been seeing en-us formatting.
  1: (state: any) => (state.locale === "en-gb" ? { ...state, locale: "en-us" } : state),
};

const settingsPersistConfig = {
  key: "settings",
  version: 1,
  storage: localforage,
  migrate: createMigrate(settingsMigrations, { debug: false }),
};

const credentialsPersistConfig = {
  key: "credentials2",
  version: 0,
  storage: localforage,
};

const encryptionKeyPersistConfig = {
  key: "encryptionKey",
  storage: session,
};

const syncSerialize = (state: any, key: string | number) => {
  if (key === "collections") {
    return state.toJS();
  }

  return state;
};

const syncDeserialize = (state: any, key: string | number) => {
  if (key === "collections") {
    return ImmutableMap(state);
  }

  return state;
};

const syncPersistConfig = {
  key: "sync",
  storage: localforage,
  transforms: [createTransform(syncSerialize, syncDeserialize)] as any,
};

const cacheSerialize = (state: any, key: string | number) => {
  if (key === "collections") {
    const typedState = state as CacheCollectionsData;
    const ret = typedState.map((x) => Etebase.toBase64(x));
    return ret.toJS();
  } else if (key === "items") {
    const typedState = state as CacheItemsData;
    const ret = typedState.map((items) => {
      return items.map((x) => Etebase.toBase64(x));
    });
    return ret.toJS();
  }

  return state;
};

const cacheDeserialize = (state: any, key: string | number) => {
  if (key === "collections") {
    return ImmutableMap<string, string>(state).map((x) => {
      return Etebase.fromBase64(x);
    });
  } else if (key === "items") {
    return ImmutableMap(state).map((item: any) => {
      return ImmutableMap<string, string>(item).map((x) => Etebase.fromBase64(x));
    });
  }

  return state;
};

const cachePersistConfig = {
  key: "cache2",
  version: 0,
  storage: localforage,
  transforms: [createTransform(cacheSerialize, cacheDeserialize)] as any,
};

const syncReducer = combineReducers({
  collections: syncCollections,
  general: syncGeneral,
});

const cacheReducer = combineReducers({
  collections,
  items,
});

const reducers = combineReducers({
  fetchCount,
  settings: persistReducer(settingsPersistConfig, settingsReducer),
  credentials: persistReducer(credentialsPersistConfig, credentials),
  encryptionKey: persistReducer(encryptionKeyPersistConfig, encryptionKeyReducer),
  sync: persistReducer(syncPersistConfig, syncReducer as unknown as Reducer<ReturnType<typeof syncReducer>>),
  cache: persistReducer(cachePersistConfig, cacheReducer as unknown as Reducer<ReturnType<typeof cacheReducer>>),
  errors: errorsReducer,
  messages: messagesReducer,
});

export default reducers;

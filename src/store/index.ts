// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import {
  legacy_createStore as createStore,
  applyMiddleware,
  type Middleware,
  type Reducer,
  type UnknownAction,
} from "redux";
import { persistStore } from "redux-persist";
import { thunk as thunkMiddleware } from "redux-thunk";
import { createLogger } from "redux-logger";
import type { ActionMeta } from "redux-actions";
import { useDispatch } from "react-redux";

import promiseMiddleware from "./promise-middleware";

import reducers from "./construct";

// Workaround babel limitation
export * from "./reducers";
export * from "./construct";

const middleware: Middleware[] = [thunkMiddleware, promiseMiddleware];

if (import.meta.env.DEV) {
  middleware.push(createLogger());
}

// FIXME: Hack, we don't actually return a promise when one is not passed.
export function asyncDispatch<T, V>(action: ActionMeta<Promise<T> | T, V>): Promise<ActionMeta<T, V>> {
  return store.dispatch(action) as any;
}

export const useAppDispatch: () => (action: any) => any = useDispatch;

export function useAsyncDispatch() {
  const dispatch = useDispatch();
  return ((action: any): any => dispatch(action) as any) as typeof asyncDispatch;
}

const rootReducer = reducers as unknown as Reducer<ReturnType<typeof reducers>, UnknownAction>;

const typedStore = createStore(rootReducer, applyMiddleware(...middleware));

// redux-actions' ActionMeta has no index signature, so redux 5 doesn't accept it as an UnknownAction.
export const store: Omit<typeof typedStore, "dispatch"> & { dispatch: (action: any) => any } = typedStore;

export const persistor = persistStore(typedStore, { manualPersist: true } as any);

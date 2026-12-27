// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { LockIcon, SaveIcon, Trash2Icon, TriangleAlertIcon, XIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";

import DateTimePicker from "../widgets/DateTimePicker";

import ConfirmationDialog from "../widgets/ConfirmationDialog";
import TimezonePicker from "../widgets/TimezonePicker";
import Toast from "../widgets/Toast";

import * as uuid from "uuid";
import ICAL from "ical.js";

import { getCurrentTimezone } from "../helpers";

import { EventType, timezoneLoadFromName } from "../pim-types";
import RRule, { type RRuleOptions } from "../widgets/RRule";
import TimeCombobox, { formatDuration } from "./TimeCombobox";
import { CollectionSelect } from "./QuickCreate";
import {
  adaptPreset,
  matchPreset,
  presetOptions,
  presetRule,
  type RepeatPreset,
  rruleOptionsFromRecur,
} from "./recurrence";
import moment from "moment";

import type { History } from "history";
import type { CachedCollection } from "../Pim/helpers";

export interface NewEventLocationState {
  start?: Date;
  end?: Date;
  allDay?: boolean;
  title?: string;
  collectionUid?: string;
}

const startOptions = Array.from(Array(96)).map((_, i) => ({ minutes: i * 15 }));

function minutesOf(date?: Date) {
  return date ? date.getHours() * 60 + date.getMinutes() : undefined;
}

function withTime(date: Date, minutes: number) {
  const ret = new Date(date);
  ret.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return ret;
}

interface PropsType {
  collections: CachedCollection[];
  initialCollection?: string;
  item?: EventType;
  onSave: (event: EventType, collectionUid: string, originalEvent?: EventType) => Promise<void>;
  onDelete: (event: EventType, collectionUid: string) => void;
  onClose: () => void;
  history: History;
  duplicate?: boolean;
  readOnly?: boolean;
}

export default class EventEdit extends React.PureComponent<PropsType> {
  public state: {
    uid: string;
    title: string;
    description: string;
    allDay: boolean;
    start?: Date;
    end?: Date;
    timezone: string | null;
    rrule?: RRuleOptions;
    repeatPreset: RepeatPreset;
    location: string;
    collectionUid: string;

    error?: string;
    showDeleteDialog: boolean;
    showDiscardDialog: boolean;
  };

  private titleInput = React.createRef<HTMLInputElement>();
  private initialSnapshot = "";

  constructor(props: PropsType) {
    super(props);
    this.state = {
      uid: "",
      title: "",
      allDay: false,
      location: "",
      description: "",
      timezone: null,

      collectionUid: "",
      showDeleteDialog: false,
      showDiscardDialog: false,
      repeatPreset: "none",
    };

    const locState = this.props.history.location.state as NewEventLocationState | undefined;
    if (locState && !this.props.item) {
      this.state.allDay = !!locState.allDay;
      this.state.start = locState.start;
      this.state.end = locState.end;
      this.state.title = locState.title ?? "";
    }

    if (this.props.item !== undefined) {
      const event = this.props.item;

      const allDay = event.startDate.isDate;
      const endDate = event.endDate.clone();

      if (allDay) {
        endDate.adjust(-1, 0, 0, 0);
      }

      if (this.props.duplicate) {
        this.state.title = event.title ? `Copy of ${event.title}` : "";
      } else {
        this.state.uid = event.uid;
        this.state.title = event.title ? event.title : "";
      }
      this.state.allDay = allDay;
      this.state.start = event.startDate.convertToZone(ICAL.Timezone.localTimezone).toJSDate();
      this.state.end = endDate.convertToZone(ICAL.Timezone.localTimezone).toJSDate();
      this.state.location = event.location ? event.location : "";
      this.state.description = event.description ? event.description : "";
      this.state.timezone = event.timezone;
      const rruleProp = this.props.item?.component.getFirstPropertyValue("rrule") as ICAL.Recur | null | undefined;
      if (rruleProp) {
        this.state.rrule = rruleOptionsFromRecur(rruleProp);
      }
    }
    if (this.props.item === undefined && !this.state.start) {
      this.state.start = moment().add(1, "hour").startOf("hour").toDate();
      this.state.end = moment(this.state.start).add(1, "hour").toDate();
    }
    if (this.props.duplicate || this.props.item === undefined) {
      this.state.uid = uuid.v4();
    }

    this.state.timezone = this.state.timezone || getCurrentTimezone();

    const known = (uid?: string) => !!uid && props.collections.some((x) => x.collection.uid === uid);
    if (!props.item && known(locState?.collectionUid)) {
      this.state.collectionUid = locState!.collectionUid!;
    } else if (known(props.initialCollection)) {
      this.state.collectionUid = props.initialCollection!;
    } else if (props.collections[0]) {
      this.state.collectionUid = props.collections[0].collection.uid;
    }

    this.onSubmit = this.onSubmit.bind(this);
    this.handleChange = this.handleChange.bind(this);
    this.handleInputChange = this.handleInputChange.bind(this);
    this.toggleAllDay = this.toggleAllDay.bind(this);
    this.onDeleteRequest = this.onDeleteRequest.bind(this);
    this.handleRepeatChange = this.handleRepeatChange.bind(this);
    this.handleRRuleChange = this.handleRRuleChange.bind(this);
    this.handleCloseToast = this.handleCloseToast.bind(this);
    this.handleStartChange = this.handleStartChange.bind(this);

    this.lastValidStart = this.state.start;
    this.state.repeatPreset = matchPreset(this.state.rrule, this.state.start ?? new Date());
    this.requestClose = this.requestClose.bind(this);
    this.onBeforeUnload = this.onBeforeUnload.bind(this);
    this.initialSnapshot = this.snapshot();
  }

  public componentDidMount() {
    window.addEventListener("beforeunload", this.onBeforeUnload);
  }

  public componentWillUnmount() {
    window.removeEventListener("beforeunload", this.onBeforeUnload);
  }

  private snapshot() {
    const { title, description, allDay, start, end, timezone, rrule, location, collectionUid } = this.state;
    return JSON.stringify({ title, description, allDay, start, end, timezone, rrule, location, collectionUid });
  }

  private collectionName(uid: string) {
    return this.props.collections.find((x) => x.collection.uid === uid)?.metadata.name ?? "another calendar";
  }

  private isDirty() {
    return this.snapshot() !== this.initialSnapshot;
  }

  private onBeforeUnload(e: BeforeUnloadEvent) {
    if (this.isDirty()) {
      e.preventDefault();
    }
  }

  public requestClose() {
    if (this.isDirty()) {
      this.setState({ showDiscardDialog: true });
    } else {
      this.props.onClose();
    }
  }

  private lastValidStart?: Date;

  public handleChange(name: string, value: string) {
    this.setState({
      [name]: value,
    });
  }

  public handleInputChange(event: React.ChangeEvent<any>) {
    const name = event.target.name;
    const value = event.target.value;
    this.handleChange(name, value);
  }

  public handleStartChange(date?: Date) {
    if (!date) {
      this.setState({ start: undefined });
      return;
    }

    const previous = this.lastValidStart;
    this.lastValidStart = date;
    let end = this.state.end;
    if (!end) {
      end = new Date(date.getTime() + 30 * 60 * 1000);
    } else if (previous) {
      end = new Date(end.getTime() + date.getTime() - previous.getTime());
    }
    const repeatPreset = adaptPreset(this.state.repeatPreset, date);
    if (repeatPreset !== "custom" && repeatPreset !== "none") {
      this.setState({ start: date, end, repeatPreset, rrule: presetRule(repeatPreset, date) });
    } else {
      this.setState({ start: date, end });
    }
  }

  public toggleAllDay() {
    this.setState({ allDay: !this.state.allDay });
  }
  public handleRepeatChange(preset: RepeatPreset) {
    const start = this.state.start ?? new Date();
    if (preset === "custom") {
      this.setState({ repeatPreset: preset, rrule: this.state.rrule ?? presetRule("weekly", start) });
    } else {
      this.setState({ repeatPreset: preset, rrule: presetRule(preset, start) });
    }
  }

  public handleRRuleChange(rrule: RRuleOptions): void {
    this.setState({ rrule: rrule });
  }

  public handleCloseToast(_event?: React.SyntheticEvent, reason?: string) {
    if (reason === "clickaway") {
      return;
    }

    this.setState({ error: "" });
  }

  public onSubmit(e: React.FormEvent<any>) {
    e.preventDefault();

    if (!this.state.start || !this.state.end) {
      this.setState({ error: "Both start and end time must be set!" });
      return;
    }

    function fromDate(date: Date, allDay: boolean) {
      const ret = ICAL.Time.fromJSDate(date, false);
      if (!allDay) {
        return ret;
      } else {
        const data = ret.toJSON();
        data.isDate = allDay;
        return ICAL.Time.fromData(data);
      }
    }

    const startDate = fromDate(this.state.start, this.state.allDay);
    const endDate = fromDate(this.state.end, this.state.allDay);

    if (this.state.allDay) {
      endDate.adjust(1, 0, 0, 0);
    }

    if (startDate.compare(endDate) >= 0) {
      this.setState({ error: "End time must be later than start time!" });
      return;
    }

    const event = this.props.item && !this.props.duplicate ? this.props.item.clone() : new EventType();

    event.uid = this.state.uid;
    event.summary = this.state.title;
    event.startDate = startDate;
    event.endDate = endDate;
    event.location = this.state.location;
    event.description = this.state.description;
    if (this.state.timezone && !this.state.allDay) {
      const timezone = timezoneLoadFromName(this.state.timezone);
      if (timezone) {
        event.startDate = event.startDate?.convertToZone(timezone);
        event.endDate = event.endDate?.convertToZone(timezone);
      }
    }
    if (this.state.rrule) {
      event.component.updatePropertyWithValue("rrule", new ICAL.Recur(this.state.rrule!));
    } else {
      event.component.removeAllProperties("rrule");
    }

    event.component.updatePropertyWithValue("last-modified", ICAL.Time.now());

    this.props
      .onSave(event, this.state.collectionUid, this.props.duplicate ? undefined : this.props.item)
      .then(() => {
        this.initialSnapshot = this.snapshot();
        this.props.onClose();
      })
      .catch((e) => {
        this.setState({ error: `Could not save event: ${e instanceof Error ? e.message : e}` });
      });
  }

  public onDeleteRequest() {
    this.setState({
      showDeleteDialog: true,
    });
  }

  public render() {
    const recurring = this.props.item?.isRecurring();
    const differentTimezone =
      this.state.timezone && this.state.timezone !== getCurrentTimezone()
        ? timezoneLoadFromName(this.state.timezone)
        : null;

    function inTimezone(date: Date) {
      return ICAL.Time.fromJSDate(date, false).convertToZone(differentTimezone!).toJSDate().toString();
    }

    const title = this.props.item && !this.props.duplicate ? "Edit Event" : "New Event";
    const moving =
      this.props.item && !this.props.duplicate && this.state.collectionUid !== this.props.item.collectionUid;
    const { start, end, allDay } = this.state;
    const startMinutes = minutesOf(start);
    const sameDay = start && end && moment(start).isSame(end, "day");
    const endOptions =
      sameDay && startMinutes !== undefined
        ? Array.from(Array(Math.max(0, Math.ceil((24 * 60 - startMinutes) / 15) - 1))).map((_, i) => {
            const minutes = startMinutes + (i + 1) * 15;
            return { minutes, detail: formatDuration(minutes - startMinutes) };
          })
        : startOptions;
    let duration: string | undefined;
    if (start && end && end >= start) {
      if (allDay) {
        const days = moment(end).startOf("day").diff(moment(start).startOf("day"), "days") + 1;
        duration = days === 1 ? "1 day" : `${days} days`;
      } else if (end > start) {
        duration = formatDuration(Math.round((end.getTime() - start.getTime()) / 60000));
      }
    }

    return (
      <Sheet open onOpenChange={(open) => !open && this.requestClose()}>
        <SheetContent
          side="right"
          showCloseButton={false}
          aria-describedby={undefined}
          className="w-full gap-0 sm:max-w-xl"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            this.titleInput.current?.focus();
          }}
        >
          <form className="flex h-full min-h-0 flex-col" onSubmit={this.onSubmit}>
            <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
              <SheetTitle className="text-lg">{title}</SheetTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Close"
                title="Close"
                onClick={this.requestClose}
              >
                <XIcon />
              </Button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
              {this.props.readOnly && (
                <Alert>
                  <LockIcon />
                  <AlertDescription>This event is in a read-only calendar, so it can't be changed.</AlertDescription>
                </Alert>
              )}
              {recurring && (
                <Alert>
                  <TriangleAlertIcon />
                  <AlertDescription>
                    This is a recurring event. For now, only editing the whole series (by editing the first instance) is
                    supported.
                  </AlertDescription>
                </Alert>
              )}
              <div className="grid gap-2">
                <Label htmlFor="event-title">Title</Label>
                <Input
                  ref={this.titleInput}
                  id="event-title"
                  name="title"
                  placeholder="Enter title"
                  value={this.state.title}
                  onChange={this.handleInputChange}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="event-collection">Saving to</Label>
                <CollectionSelect
                  id="event-collection"
                  collections={this.props.collections}
                  value={this.state.collectionUid}
                  disabled={this.props.readOnly}
                  onChange={(value) => this.handleChange("collectionUid", value)}
                  className="w-full sm:w-72"
                />
                {moving && (
                  <p className="text-xs text-muted-foreground">
                    The event will be moved from {this.collectionName(this.props.item!.collectionUid!)}.
                  </p>
                )}
              </div>

              <div className="grid gap-3">
                <div className="grid gap-2">
                  <span className="text-sm font-medium">Starts</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <DateTimePicker
                      dateOnly
                      className="w-52"
                      placeholder="Start date"
                      value={this.state.start}
                      onChange={(date?: Date) =>
                        this.handleStartChange(
                          date && withTime(date, minutesOf(this.state.start ?? this.lastValidStart) ?? 9 * 60)
                        )
                      }
                    />
                    {!this.state.allDay && (
                      <TimeCombobox
                        label="Start time"
                        value={minutesOf(this.state.start)}
                        options={startOptions}
                        onChange={(minutes) =>
                          this.handleStartChange(withTime(this.state.start ?? new Date(), minutes))
                        }
                      />
                    )}
                  </div>
                  {differentTimezone && this.state.start && (
                    <p className="text-xs text-muted-foreground">{inTimezone(this.state.start)}</p>
                  )}
                </div>
                <div className="grid gap-2">
                  <span className="text-sm font-medium">Ends</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <DateTimePicker
                      dateOnly
                      className="w-52"
                      placeholder="End date"
                      value={this.state.end}
                      onChange={(date?: Date) =>
                        this.setState({
                          end: date && withTime(date, minutesOf(this.state.end) ?? minutesOf(this.state.start) ?? 0),
                        })
                      }
                    />
                    {!this.state.allDay && (
                      <TimeCombobox
                        label="End time"
                        value={minutesOf(this.state.end)}
                        options={endOptions}
                        onChange={(minutes) =>
                          this.setState({ end: withTime(this.state.end ?? this.state.start ?? new Date(), minutes) })
                        }
                      />
                    )}
                    {duration && (
                      <output className="text-sm text-muted-foreground" aria-label="Duration">
                        {duration}
                      </output>
                    )}
                  </div>
                  {differentTimezone && this.state.end && (
                    <p className="text-xs text-muted-foreground">{inTimezone(this.state.end)}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox id="event-all-day" checked={this.state.allDay} onCheckedChange={this.toggleAllDay} />
                <Label htmlFor="event-all-day">All Day</Label>
              </div>

              <div className="flex flex-col gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="event-repeat">Repeat</Label>
                  <Select
                    value={this.state.repeatPreset}
                    onValueChange={(value) => this.handleRepeatChange(value as RepeatPreset)}
                  >
                    <SelectTrigger id="event-repeat" className="w-full sm:w-80">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {presetOptions(this.state.start ?? new Date()).map((x) => (
                        <SelectItem key={x.value} value={x.value}>
                          {x.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {this.state.repeatPreset === "custom" && this.state.rrule && (
                  <RRule onChange={this.handleRRuleChange} rrule={this.state.rrule} start={this.state.start} />
                )}
              </div>

              {!this.state.allDay && (
                <TimezonePicker
                  className="sm:w-72"
                  value={this.state.timezone}
                  onChange={(zone) => this.setState({ timezone: zone })}
                />
              )}

              <div className="grid gap-2">
                <Label htmlFor="event-location">Location</Label>
                <Input
                  id="event-location"
                  name="location"
                  placeholder="Add location"
                  value={this.state.location}
                  onChange={this.handleInputChange}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="event-description">Description</Label>
                <Textarea
                  id="event-description"
                  name="description"
                  placeholder="Add description"
                  value={this.state.description}
                  onChange={this.handleInputChange}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t px-5 py-3">
              {this.props.item && !this.props.duplicate && !this.props.readOnly && (
                <Button type="button" variant="ghost" className="text-destructive" onClick={this.onDeleteRequest}>
                  <Trash2Icon />
                  Delete
                </Button>
              )}
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="outline" onClick={this.requestClose}>
                  Cancel
                </Button>
                <Button type="submit" disabled={this.props.readOnly}>
                  <SaveIcon />
                  Save
                </Button>
              </div>
            </div>
          </form>
          <Toast open={!!this.state.error} severity="error" onClose={this.handleCloseToast}>
            ERROR! {this.state.error}
          </Toast>
        </SheetContent>
        <ConfirmationDialog
          title="Delete Confirmation"
          labelOk="Delete"
          destructive
          open={this.state.showDeleteDialog}
          onOk={() => this.props.onDelete(this.props.item!, this.props.initialCollection!)}
          onCancel={() => this.setState({ showDeleteDialog: false })}
        >
          Are you sure you would like to delete this event?
        </ConfirmationDialog>
        <ConfirmationDialog
          title="Discard changes?"
          labelOk="Discard"
          destructive
          open={this.state.showDiscardDialog}
          onOk={() => {
            this.setState({ showDiscardDialog: false });
            this.props.onClose();
          }}
          onCancel={() => this.setState({ showDiscardDialog: false })}
        >
          You have unsaved changes to this event. Do you want to discard them?
        </ConfirmationDialog>
      </Sheet>
    );
  }
}

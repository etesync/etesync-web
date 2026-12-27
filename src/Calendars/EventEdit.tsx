// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { SaveIcon, Trash2Icon, TriangleAlertIcon, XIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

import type { History } from "history";
import type { CachedCollection } from "../Pim/helpers";

export interface NewEventLocationState {
  start?: Date;
  end?: Date;
  allDay?: boolean;
  title?: string;
  collectionUid?: string;
}

interface PropsType {
  collections: CachedCollection[];
  initialCollection?: string;
  item?: EventType;
  onSave: (event: EventType, collectionUid: string, originalEvent?: EventType) => Promise<void>;
  onDelete: (event: EventType, collectionUid: string) => void;
  onCancel: () => void;
  history: History;
  duplicate?: boolean;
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
    location: string;
    collectionUid: string;

    error?: string;
    showDeleteDialog: boolean;
  };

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
        this.state.rrule = rruleProp.toJSON() as any;
        if (this.state.rrule && rruleProp.until) {
          this.state.rrule.until = rruleProp.until;
        }
      }
    }
    if (this.props.duplicate || this.props.item === undefined) {
      this.state.uid = uuid.v4();
    }

    this.state.timezone = this.state.timezone || getCurrentTimezone();

    if (props.initialCollection) {
      this.state.collectionUid = props.initialCollection;
    } else if (locState?.collectionUid && props.collections.some((x) => x.collection.uid === locState.collectionUid)) {
      this.state.collectionUid = locState.collectionUid;
    } else if (props.collections[0]) {
      this.state.collectionUid = props.collections[0].collection.uid;
    }

    this.onSubmit = this.onSubmit.bind(this);
    this.handleChange = this.handleChange.bind(this);
    this.handleInputChange = this.handleInputChange.bind(this);
    this.toggleAllDay = this.toggleAllDay.bind(this);
    this.onDeleteRequest = this.onDeleteRequest.bind(this);
    this.toggleRecurring = this.toggleRecurring.bind(this);
    this.handleRRuleChange = this.handleRRuleChange.bind(this);
    this.handleCloseToast = this.handleCloseToast.bind(this);
    this.handleStartChange = this.handleStartChange.bind(this);

    this.lastValidStart = this.state.start;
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
    this.setState({ start: date, end });
  }

  public toggleAllDay() {
    this.setState({ allDay: !this.state.allDay });
  }
  public toggleRecurring() {
    const value = this.state.rrule ? undefined : { freq: "WEEKLY", interval: 1 };
    this.setState({ rrule: value });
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
    }

    event.component.updatePropertyWithValue("last-modified", ICAL.Time.now());

    this.props
      .onSave(event, this.state.collectionUid, this.props.duplicate ? undefined : this.props.item)
      .then(() => {
        this.props.history.goBack();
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

    return (
      <>
        <h2 className="text-2xl font-semibold">
          {this.props.item && !this.props.duplicate ? "Edit Event" : "New Event"}
        </h2>
        {recurring && (
          <Alert>
            <TriangleAlertIcon />
            <AlertDescription>
              This is a recurring event. For now, only editing the whole series (by editing the first instance) is
              supported.
            </AlertDescription>
          </Alert>
        )}
        <Toast open={!!this.state.error} severity="error" onClose={this.handleCloseToast}>
          ERROR! {this.state.error}
        </Toast>
        <form className="flex flex-col gap-5" onSubmit={this.onSubmit}>
          <div className="grid gap-2">
            <Label htmlFor="event-title">Title</Label>
            <Input
              id="event-title"
              name="title"
              placeholder="Enter title"
              value={this.state.title}
              onChange={this.handleInputChange}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="event-collection">Saving to</Label>
            <Select
              name="collectionUid"
              value={this.state.collectionUid}
              disabled={this.props.item !== undefined && !this.props.duplicate}
              onValueChange={(value) => this.handleChange("collectionUid", value)}
            >
              <SelectTrigger id="event-collection" className="w-full sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {this.props.collections.map((x) => (
                  <SelectItem key={x.collection.uid} value={x.collection.uid}>
                    {x.metadata.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <span className="text-sm font-medium">Starts</span>
              <DateTimePicker
                dateOnly={this.state.allDay}
                placeholder="Start"
                value={this.state.start}
                onChange={this.handleStartChange}
              />
              {differentTimezone && this.state.start && (
                <p className="text-xs text-muted-foreground">{inTimezone(this.state.start)}</p>
              )}
            </div>
            <div className="grid content-start gap-2">
              <span className="text-sm font-medium">Ends</span>
              <DateTimePicker
                dateOnly={this.state.allDay}
                placeholder="End"
                value={this.state.end}
                onChange={(date?: Date) => this.setState({ end: date })}
              />
              {differentTimezone && this.state.end && (
                <p className="text-xs text-muted-foreground">{inTimezone(this.state.end)}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Checkbox id="event-all-day" checked={this.state.allDay} onCheckedChange={this.toggleAllDay} />
            <Label htmlFor="event-all-day">All Day</Label>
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

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Checkbox id="event-recurring" checked={!!this.state.rrule} onCheckedChange={this.toggleRecurring} />
              <Label htmlFor="event-recurring">Recurring</Label>
            </div>
            {this.state.rrule && <RRule onChange={this.handleRRuleChange} rrule={this.state.rrule} />}
          </div>

          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={this.props.onCancel}>
              <XIcon />
              Cancel
            </Button>

            {this.props.item && (
              <Button type="button" variant="destructive" onClick={this.onDeleteRequest}>
                <Trash2Icon />
                Delete
              </Button>
            )}

            <Button type="submit">
              <SaveIcon />
              Save
            </Button>
          </div>
        </form>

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
      </>
    );
  }
}

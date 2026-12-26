// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";

import { CircleCheckIcon, CircleIcon, ListPlusIcon, SaveIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

import DateTimePicker from "../widgets/DateTimePicker";

import ConfirmationDialog from "../widgets/ConfirmationDialog";
import TimezonePicker from "../widgets/TimezonePicker";
import Toast from "../widgets/Toast";

import * as uuid from "uuid";
import ICAL from "ical.js";

import { getCurrentTimezone, mapPriority } from "../helpers";

import { TaskType, TaskStatusType, timezoneLoadFromName, TaskPriorityType, TaskTags } from "../pim-types";

import RRule, { type RRuleOptions } from "../widgets/RRule";
import type { CachedCollection } from "../Pim/helpers";
import { priorityClasses, priorityOptions } from "./priority";
import TagInput from "./TagInput";
import ParentTaskPicker from "./ParentTaskPicker";
import { childrenOf, parentCandidates } from "./hierarchy";
import UnsavedChangesGuard from "./UnsavedChangesGuard";

interface PropsType {
  collections: CachedCollection[];
  initialCollection?: string;
  initialParent?: string;
  item?: TaskType;
  tasks: TaskType[];
  onSave: (item: TaskType, collectionUid: string, originalItem?: TaskType) => Promise<void>;
  onDelete: (item: TaskType, collectionUid: string) => void;
  /** Leaves the editor; savedTask is set when a new task was just saved. */
  onClose: (savedTask?: TaskType) => void;
  onOpenTask?: (task: TaskType) => void;
  onAddSubtask?: (parent: TaskType) => void;
  autoFocus?: boolean;
}

interface FormState {
  uid: string;
  title: string;
  status: TaskStatusType;
  priority: TaskPriorityType;
  includeTime: boolean;
  start?: Date;
  due?: Date;
  timezone: string | null;
  rrule?: RRuleOptions;
  location: string;
  description: string;
  tags: string[];
  collectionUid: string;
  parentUid?: string;
}

function formStateFromProps(props: PropsType): FormState {
  const state: FormState = {
    uid: "",
    title: "",
    status: TaskStatusType.NeedsAction,
    priority: TaskPriorityType.Undefined,
    includeTime: false,
    location: "",
    description: "",
    tags: [],
    timezone: null,
    collectionUid: "",
  };

  if (props.item !== undefined) {
    const task = props.item;

    state.uid = task.uid;
    state.title = task.title ? task.title : "";
    state.status = task.status ?? TaskStatusType.NeedsAction;
    state.priority = task.priority ?? TaskPriorityType.Undefined;
    if (task.startDate) {
      state.includeTime = !task.startDate.isDate;
      state.start = task.startDate.convertToZone(ICAL.Timezone.localTimezone).toJSDate();
    }
    if (task.dueDate) {
      state.includeTime = !task.dueDate.isDate;
      state.due = task.dueDate.convertToZone(ICAL.Timezone.localTimezone).toJSDate();
    }
    const rrule = task.rrule;
    if (rrule) {
      state.rrule = rrule.toJSON() as any;
      if (state.rrule && rrule.until) {
        state.rrule.until = rrule.until;
      }
    }
    state.location = task.location ? task.location : "";
    state.description = task.description ? task.description : "";
    state.timezone = task.timezone;
    state.tags = task.tags;
    state.parentUid = task.relatedTo;
  } else {
    state.uid = uuid.v4();
    state.parentUid = props.initialParent;
  }

  state.timezone = state.timezone || getCurrentTimezone();

  if (props.initialCollection) {
    state.collectionUid = props.initialCollection;
  } else if (props.collections[0]) {
    state.collectionUid = props.collections[0].collection.uid;
  }

  return state;
}

function snapshot(state: FormState) {
  return JSON.stringify([
    state.title,
    state.status,
    state.priority,
    state.includeTime,
    state.start?.getTime(),
    state.due?.getTime(),
    state.timezone,
    state.rrule,
    state.location,
    state.description,
    state.tags,
    state.collectionUid,
    state.parentUid,
  ]);
}

export default class TaskEdit extends React.PureComponent<PropsType> {
  public state: FormState & {
    baseline: string;
    saving: boolean;
    error?: string;
    showDeleteDialog: boolean;
  };

  private leaving = false;

  constructor(props: PropsType) {
    super(props);
    const form = formStateFromProps(props);
    this.state = { ...form, baseline: snapshot(form), saving: false, showDeleteDialog: false };

    this.onSubmit = this.onSubmit.bind(this);
    this.handleChange = this.handleChange.bind(this);
    this.handleInputChange = this.handleInputChange.bind(this);
    this.toggleTime = this.toggleTime.bind(this);
    this.toggleRecurring = this.toggleRecurring.bind(this);
    this.handleRRuleChange = this.handleRRuleChange.bind(this);
    this.onDeleteRequest = this.onDeleteRequest.bind(this);
    this.handleCloseToast = this.handleCloseToast.bind(this);
    this.handleCollectionChange = this.handleCollectionChange.bind(this);
    this.shouldBlockNavigation = this.shouldBlockNavigation.bind(this);
  }

  public componentDidUpdate(prevProps: PropsType) {
    if (prevProps.item !== this.props.item && this.props.item && !this.isDirty() && !this.state.saving) {
      const form = formStateFromProps(this.props);
      this.setState({ ...form, baseline: snapshot(form) });
    }
  }

  public isDirty() {
    return snapshot(this.state) !== this.state.baseline;
  }

  public shouldBlockNavigation() {
    return !this.leaving && this.isDirty();
  }

  public handleCollectionChange(collectionUid: string) {
    const parentUid = this.state.parentUid;
    const keepParent =
      parentUid && this.props.tasks.some((x) => x.collectionUid === collectionUid && x.uid === parentUid);
    this.setState({ collectionUid, parentUid: keepParent ? parentUid : undefined });
  }

  public handleChange(name: string, value: string | number | string[]) {
    this.setState({
      [name]: value,
    });
  }

  public handleInputChange(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const name = event.target.name;
    const value = event.target.value;
    this.handleChange(name, value);
  }

  public toggleTime() {
    this.setState({ includeTime: !this.state.includeTime });
  }

  public handleCloseToast(_event?: React.SyntheticEvent, reason?: string) {
    if (reason === "clickaway") {
      return;
    }

    this.setState({ error: "" });
  }

  public toggleRecurring() {
    const value = this.state.rrule ? undefined : { freq: "WEEKLY", interval: 1 };
    this.setState({ rrule: value });
  }

  public handleRRuleChange(rrule: RRuleOptions): void {
    this.setState({ rrule: rrule });
  }

  public onSubmit(e: React.FormEvent<any>) {
    e.preventDefault();

    if (this.state.rrule && !(this.state.start || this.state.due)) {
      this.setState({ error: "A recurring task must have either Hide Until or Due Date set!" });
      return;
    }

    function fromDate(date: Date | undefined, includeTime: boolean) {
      if (!date) {
        return undefined;
      }
      const ret = ICAL.Time.fromJSDate(date, false);
      if (includeTime) {
        return ret;
      } else {
        const data = ret.toJSON();
        data.isDate = true;
        return ICAL.Time.fromData(data);
      }
    }

    const startDate = fromDate(this.state.start, this.state.includeTime);
    const dueDate = fromDate(this.state.due, this.state.includeTime);

    if (startDate && dueDate) {
      if (startDate.compare(dueDate) >= 0) {
        this.setState({ error: "End time must be later than start time!" });
        return;
      }
    }

    const task = this.props.item ? this.props.item.clone() : new TaskType(null);

    task.uid = this.state.uid;
    task.summary = this.state.title;
    task.status = this.state.status;
    task.priority = this.state.priority;
    task.tags = this.state.tags;
    if (startDate) {
      task.startDate = startDate;
    }
    task.dueDate = dueDate;
    if (this.state.rrule) {
      task.rrule = new ICAL.Recur(this.state.rrule);
    }
    task.location = this.state.location;
    task.description = this.state.description;
    if (this.state.parentUid !== task.relatedTo) {
      task.relatedTo = this.state.parentUid;
    }
    if (this.state.timezone && this.state.includeTime) {
      const timezone = timezoneLoadFromName(this.state.timezone);
      if (timezone) {
        if (task.startDate) {
          task.startDate = task.startDate.convertToZone(timezone);
        }
        if (task.dueDate) {
          task.dueDate = task.dueDate.convertToZone(timezone);
        }
      }
    }

    task.component.updatePropertyWithValue("last-modified", ICAL.Time.now());
    if (!this.props.item) {
      const utcNow = ICAL.Time.fromJSDate(new Date(), true);
      task.component.updatePropertyWithValue("created", utcNow);
      task.component.updatePropertyWithValue("dtstamp", utcNow);
    }

    this.setState({ saving: true });
    this.props
      .onSave(task, this.state.collectionUid, this.props.item)
      .then(() => {
        const nextTask = task.finished && task.getNextOccurence();
        if (nextTask) {
          return this.props.onSave(nextTask, this.state.collectionUid);
        } else {
          return Promise.resolve();
        }
      })
      .then(() => {
        if (this.props.item) {
          this.setState({ saving: false, baseline: snapshot(this.state) });
        } else {
          this.leaving = true;
          this.props.onClose(task);
        }
      })
      .catch(() => {
        this.setState({ saving: false, error: "Could not save task" });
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
      this.state.timezone && this.state.timezone !== getCurrentTimezone() && timezoneLoadFromName(this.state.timezone);
    const editing = this.props.item !== undefined;
    const candidates = parentCandidates(this.props.tasks, this.state.collectionUid, this.state.uid);
    const subtasks = editing
      ? childrenOf(
          this.props.tasks.filter((x) => x.collectionUid === this.props.item!.collectionUid),
          this.props.item!.uid
        ).sort((a, b) => {
          if (!!a.finished !== !!b.finished) {
            return a.finished ? 1 : -1;
          }
          return (a.title ?? "").localeCompare(b.title ?? "");
        })
      : [];
    const dirty = this.isDirty();

    return (
      <div className="flex min-h-full flex-col">
        <UnsavedChangesGuard shouldBlock={this.shouldBlockNavigation} />
        <Toast open={!!this.state.error} severity="error" onClose={this.handleCloseToast}>
          ERROR! {this.state.error}
        </Toast>
        <form className="@container flex flex-1 flex-col" onSubmit={this.onSubmit}>
          <div className="flex flex-1 flex-col gap-5 p-4 sm:p-5">
            {recurring && (
              <Alert>
                <TriangleAlertIcon />
                <AlertDescription>
                  This is a recurring task, for now, only editing the whole series (by editing the first instance) is
                  supported.
                </AlertDescription>
              </Alert>
            )}

            <div className="grid gap-1">
              <Label htmlFor="task-title" className="sr-only">
                Title
              </Label>
              <Input
                id="task-title"
                name="title"
                placeholder="Task name"
                autoComplete="off"
                autoFocus={this.props.autoFocus}
                className="-mx-2 h-auto border-transparent px-2 py-1.5 text-xl font-semibold shadow-none hover:border-input md:text-xl dark:bg-transparent"
                value={this.state.title}
                onChange={this.handleInputChange}
              />
            </div>

            <div className="grid gap-5 @sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="task-collection">Saving to</Label>
                <Select value={this.state.collectionUid} disabled={editing} onValueChange={this.handleCollectionChange}>
                  <SelectTrigger id="task-collection" className="w-full" aria-disabled={editing || undefined}>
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

              <div className="grid gap-2">
                <Label htmlFor="task-status">Status</Label>
                <Select value={this.state.status} onValueChange={(value) => this.handleChange("status", value)}>
                  <SelectTrigger id="task-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={TaskStatusType.NeedsAction}>Needs action</SelectItem>
                    <SelectItem value={TaskStatusType.InProcess}>In progress</SelectItem>
                    <SelectItem value={TaskStatusType.Completed}>Completed</SelectItem>
                    <SelectItem value={TaskStatusType.Cancelled}>Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-2">
              <Label id="task-priority-label">Priority</Label>
              <RadioGroup
                aria-labelledby="task-priority-label"
                className="flex flex-wrap gap-x-6 gap-y-2"
                value={String(mapPriority(this.state.priority))}
                onValueChange={(value) => this.handleChange("priority", Number(value))}
              >
                {priorityOptions.map((option) => {
                  const colors = priorityClasses[option.value];
                  return (
                    <div key={option.value} className="flex items-center gap-2">
                      <RadioGroupItem
                        id={`task-priority-${option.value}`}
                        value={String(option.value)}
                        className={cn("size-5 border-2", colors.border, colors.text, "[&_svg]:fill-current")}
                      />
                      <Label htmlFor={`task-priority-${option.value}`} className={cn("font-normal", colors.text)}>
                        {option.label}
                      </Label>
                    </div>
                  );
                })}
              </RadioGroup>
            </div>

            <div className="grid gap-5 @lg:grid-cols-2">
              <div className="grid content-start gap-2">
                <Label asChild>
                  <span>Due</span>
                </Label>
                <DateTimePicker
                  dateOnly={!this.state.includeTime}
                  placeholder="Due"
                  value={this.state.due}
                  onChange={(date?: Date) => this.setState({ due: date })}
                />
                {differentTimezone && this.state.due && (
                  <p className="text-sm text-muted-foreground">
                    {ICAL.Time.fromJSDate(this.state.due, false).convertToZone(differentTimezone).toJSDate().toString()}
                  </p>
                )}
              </div>

              <div className="grid content-start gap-2">
                <Label asChild>
                  <span>Hide until</span>
                </Label>
                <DateTimePicker
                  dateOnly={!this.state.includeTime}
                  placeholder="Hide until"
                  value={this.state.start}
                  onChange={(date?: Date) => this.setState({ start: date })}
                />
                {differentTimezone && this.state.start && (
                  <p className="text-sm text-muted-foreground">
                    {ICAL.Time.fromJSDate(this.state.start, false)
                      .convertToZone(differentTimezone)
                      .toJSDate()
                      .toString()}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-x-8 gap-y-3">
              <div className="flex items-center gap-3">
                <Switch id="task-include-time" checked={this.state.includeTime} onCheckedChange={this.toggleTime} />
                <Label htmlFor="task-include-time" className="font-normal">
                  Include time
                </Label>
              </div>

              <div className="flex items-center gap-3">
                <Switch id="task-recurring" checked={!!this.state.rrule} onCheckedChange={this.toggleRecurring} />
                <Label htmlFor="task-recurring" className="font-normal">
                  Recurring
                </Label>
              </div>
            </div>

            {this.state.includeTime && (
              <TimezonePicker value={this.state.timezone} onChange={(zone) => this.setState({ timezone: zone })} />
            )}

            {this.state.rrule && (
              <RRule
                onChange={this.handleRRuleChange}
                rrule={this.state.rrule ? this.state.rrule : { freq: "DAILY", interval: 1 }}
              />
            )}

            <div className="grid gap-2">
              <Label htmlFor="task-parent">Parent task</Label>
              <ParentTaskPicker
                id="task-parent"
                value={this.state.parentUid}
                candidates={candidates}
                onChange={(parentUid) => this.setState({ parentUid })}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="task-description">Description</Label>
              <Textarea
                id="task-description"
                name="description"
                placeholder="Add description"
                value={this.state.description}
                onChange={this.handleInputChange}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="task-location">Location</Label>
              <Input
                id="task-location"
                name="location"
                placeholder="Add location"
                value={this.state.location}
                onChange={this.handleInputChange}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="task-tags">Tags</Label>
              <TagInput
                id="task-tags"
                value={this.state.tags}
                suggestions={TaskTags}
                onChange={(tags) => this.handleChange("tags", tags)}
              />
            </div>

            {editing && (
              <section aria-labelledby="task-subtasks-heading" className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 id="task-subtasks-heading" className="text-sm font-medium">
                    Subtasks
                  </h3>
                  {this.props.onAddSubtask && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => this.props.onAddSubtask!(this.props.item!)}
                    >
                      <ListPlusIcon />
                      Add subtask
                    </Button>
                  )}
                </div>
                {subtasks.length > 0 ? (
                  <ul className="flex flex-col">
                    {subtasks.map((subtask) => (
                      <li key={subtask.uid}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                          onClick={() => this.props.onOpenTask?.(subtask)}
                        >
                          {subtask.finished ? (
                            <CircleCheckIcon className="size-4 shrink-0 text-muted-foreground" aria-label="Completed" />
                          ) : (
                            <CircleIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          )}
                          <span
                            className={cn(
                              "min-w-0 break-words",
                              subtask.finished && "text-muted-foreground line-through"
                            )}
                          >
                            {subtask.title || "Untitled task"}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-2 text-sm text-muted-foreground">No subtasks</p>
                )}
              </section>
            )}
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t bg-card/95 p-3 backdrop-blur supports-[backdrop-filter]:bg-card/80">
            {editing && (
              <Button type="button" variant="ghost" className="text-destructive" onClick={this.onDeleteRequest}>
                <Trash2Icon />
                Delete
              </Button>
            )}
            <span className="flex-1" />
            {dirty && editing && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
            <Button type="button" variant="outline" onClick={() => this.props.onClose()}>
              Cancel
            </Button>
            <Button type="submit" disabled={this.state.saving || (editing && !dirty)}>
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
          onOk={() => {
            this.leaving = true;
            this.props.onDelete(this.props.item!, this.props.initialCollection!);
          }}
          onCancel={() => this.setState({ showDeleteDialog: false })}
        >
          Are you sure you would like to delete this task?
        </ConfirmationDialog>
      </div>
    );
  }
}

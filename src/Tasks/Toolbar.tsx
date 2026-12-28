import { useId } from "react";
import type * as React from "react";
import {
  ArrowDownUpIcon,
  CheckIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
} from "lucide-react";

const PopoverClose = PopoverPrimitive.Close;

import { useSelector } from "react-redux";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Popover as PopoverPrimitive } from "radix-ui";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

import { setSettings } from "../store/actions";
import type { StoreState } from "../store";
import { useAppDispatch } from "../store";

const sortOptions = [
  { name: "smart", label: "Smart" },
  { name: "dueDate", label: "Due Date" },
  { name: "priority", label: "Priority" },
  { name: "title", label: "Title" },
  { name: "lastModifiedDate", label: "Last Modified" },
  { name: "created", label: "Created" },
];

interface PropsType {
  showCompleted: boolean;
  showHidden: boolean;
  setShowCompleted: (completed: boolean) => void;
  setShowHidden: (hidden: boolean) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  completedInView: number;
  onClearCompleted: () => void;
  sidebarVisible: boolean;
  onToggleSidebar: () => void;
  title: React.ReactNode;
  menu?: React.ReactNode;
  children?: React.ReactNode;
}

function OptionSwitch(props: { label: string; checked: boolean; onCheckedChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-6">
      <Label htmlFor={id} className="font-normal">
        {props.label}
      </Label>
      <Switch id={id} checked={props.checked} onCheckedChange={props.onCheckedChange} />
    </div>
  );
}

export default function Toolbar(props: PropsType) {
  const { showCompleted, setShowCompleted, searchTerm, setSearchTerm, showHidden, setShowHidden } = props;

  const dispatch = useAppDispatch();
  const taskSettings = useSelector((state: StoreState) => state.settings.taskSettings);
  const { sortBy } = taskSettings;

  const handleSortChange = (sort: string) => {
    dispatch(setSettings({ taskSettings: { ...taskSettings, sortBy: sort } }));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-9 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label={props.sidebarVisible ? "Hide lists" : "Show lists"}
          title={props.sidebarVisible ? "Hide lists" : "Show lists"}
          onClick={props.onToggleSidebar}
        >
          {props.sidebarVisible ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
        </Button>
        <div className="min-w-0 flex-1">{props.title}</div>
        {props.children}
      </div>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            placeholder="Search"
            aria-label="Search tasks"
            className="pl-8"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" title="Sort" aria-label="Sort">
              <ArrowDownUpIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {sortOptions.map((option) => (
              <DropdownMenuItem key={option.name} onSelect={() => handleSortChange(option.name)}>
                <CheckIcon className={cn(sortBy !== option.name && "invisible")} aria-hidden />
                {option.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" title="Options" aria-label="Options">
              <SlidersHorizontalIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="flex w-60 flex-col gap-4">
            <OptionSwitch label="Show completed" checked={showCompleted} onCheckedChange={setShowCompleted} />
            <OptionSwitch label="Show hidden" checked={showHidden} onCheckedChange={setShowHidden} />
            <Separator />
            <PopoverClose asChild>
              <Button
                variant="ghost"
                size="sm"
                className="-mx-2 justify-start text-destructive hover:text-destructive"
                disabled={props.completedInView === 0}
                onClick={props.onClearCompleted}
              >
                <Trash2Icon />
                Clear completed
                <span className="ml-auto text-xs text-muted-foreground tabular-nums">{props.completedInView}</span>
              </Button>
            </PopoverClose>
          </PopoverContent>
        </Popover>

        {props.menu}
      </div>
    </div>
  );
}

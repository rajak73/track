import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * One responsive strategy for every data list in the product.
 *
 * Before this, every table simply got `overflow-x-auto`, which on a 390px phone means a seven
 * column list of customers becomes a sideways scroll — the exact thing a salon owner standing at
 * a counter cannot use.
 *
 * `layout="cards"` (the default for operational lists) keeps a real `<table>` on desktop, where
 * density genuinely helps, and below `md` restyles the same elements into stacked cards: the
 * header row is hidden, each row becomes a bordered card, and each cell shows the label from its
 * `data-label` attribute beside its value. The markup does not change — semantics, screen-reader
 * behaviour and row-based test selectors all survive the breakpoint, which is why the conversion
 * lives here and not in each page.
 *
 * `layout="scroll"` keeps the old behaviour, for the rare grid where the columns only mean
 * something read against each other.
 */
const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement> & { layout?: "cards" | "scroll" }
>(({ className, layout = "scroll", ...props }, ref) => (
  // Always scrollable: below md the card layout makes the table block-level so it never
  // overflows, and above md a dense list still needs somewhere to go on a narrow laptop.
  <div className="relative w-full overflow-x-auto">
    <table
      ref={ref}
      data-layout={layout}
      className={cn("w-full caption-bottom text-sm", className)}
      {...props}
    />
  </div>
));
Table.displayName = "Table";
const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn("[&_tr]:border-b", className)} {...props} />
));
TableHeader.displayName = "TableHeader";
const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn("[&_tr:last-child]:border-0", className)} {...props} />
));
TableBody.displayName = "TableBody";
const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn(
        "hover:bg-muted/40 data-[state=selected]:bg-muted border-b transition-colors",
        className,
      )}
      {...props}
    />
  ),
);
TableRow.displayName = "TableRow";
const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      "text-muted-foreground h-10 px-3 text-left align-middle text-xs font-semibold uppercase tracking-wide [&:has([role=checkbox])]:pr-0",
      className,
    )}
    {...props}
  />
));
TableHead.displayName = "TableHead";
const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn(
      "px-3 py-2.5 align-middle [&:has([role=checkbox])]:pr-0",
      // The label is rendered by CSS from data-label below md; see globals.css.
      "max-md:before:text-muted-foreground max-md:before:mr-2 max-md:before:content-[attr(data-label)]",
      className,
    )}
    {...props}
  />
));
TableCell.displayName = "TableCell";

export { Table, TableHeader, TableBody, TableHead, TableRow, TableCell };

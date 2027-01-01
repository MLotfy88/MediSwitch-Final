# MediSwitch Layout Specifications

## Overall Layout Structure

```
┌─────────────────────────────────────────────────────────────┐
│                         VIEWPORT                            │
├────────────┬────────────────────────────────────────────────┤
│            │              TOP HEADER                        │
│            ├────────────────────────────────────────────────┤
│   SIDEBAR  │                                                │
│    (fixed) │              MAIN CONTENT                      │
│            │               (scrollable)                     │
│            │                                                │
│            │                                                │
└────────────┴────────────────────────────────────────────────┘
```

## Sidebar

### Dimensions
- **Expanded Width**: 256px (16rem / w-64)
- **Collapsed Width**: 80px (5rem / w-20)
- **Height**: 100vh (fixed to viewport)
- **Position**: Fixed left

### Structure
```
┌─────────────────┐
│     LOGO        │  ← 6rem padding, border-bottom
├─────────────────┤
│                 │
│   NAVIGATION    │  ← flex-1, scrollable
│     LINKS       │
│                 │
├─────────────────┤
│   COLLAPSE      │  ← border-top
│    LOGOUT       │
└─────────────────┘
```

### Responsive Behavior
- **Desktop (≥1024px)**: Full sidebar visible
- **Tablet/Mobile (<1024px)**: Collapsed sidebar (icons only)

### Collapse Animation
- Transition: `width 300ms ease`
- Icons remain centered
- Text fades out

## Top Header

### Dimensions
- **Height**: Auto (approx. 72px with padding)
- **Position**: Sticky top
- **Backdrop**: Blur effect (backdrop-blur-xl)

### Structure
```
┌────────────────────────────────────────────────────────────┐
│  PAGE TITLE              SEARCH    THEME  NOTIF   AVATAR   │
│  Subtitle                [⌘K]       ☀️     🔔      [A]     │
└────────────────────────────────────────────────────────────┘
```

### Elements
- **Left**: Page title + subtitle
- **Right**: Search bar (hidden on mobile), theme toggle, notifications, avatar

## Main Content Area

### Dimensions
- **Margin Left**: 256px (expanded) / 80px (collapsed)
- **Padding**: 1.5rem (24px)
- **Min Height**: 100vh
- **Max Width**: None (full width)

### Grid Systems Used

#### Stats Grid (4 columns)
```
┌────────┬────────┬────────┬────────┐
│ STAT 1 │ STAT 2 │ STAT 3 │ STAT 4 │
└────────┴────────┴────────┴────────┘
```
- Desktop: 4 columns
- Tablet: 2 columns
- Mobile: 1 column

#### Charts Grid (2 columns)
```
┌───────────────┬───────────────┐
│   CHART 1     │   CHART 2     │
└───────────────┴───────────────┘
```
- Desktop: 2 columns
- Tablet/Mobile: 1 column (stacked)

#### Content Grid (2 columns)
```
┌───────────────┬───────────────┐
│   CONTENT 1   │   CONTENT 2   │
└───────────────┴───────────────┘
```
- Desktop: 2 columns
- Tablet/Mobile: 1 column (stacked)

## Page-Specific Layouts

### Login Page
```
┌─────────────────────────────────────────┐
│                                         │
│           ┌─────────────┐               │
│           │             │               │
│           │  LOGIN CARD │               │
│           │   (max-w-md)│               │
│           │             │               │
│           └─────────────┘               │
│                                         │
└─────────────────────────────────────────┘
```
- Centered card layout
- Background effects (blur circles)
- No sidebar/header

### Dashboard Page
```
┌─────────────────────────────────────────┐
│ [STAT] [STAT] [STAT] [STAT]             │
├──────────────────┬──────────────────────┤
│   AREA CHART     │    BAR CHART         │
├──────────────────┼──────────────────────┤
│ RECENT UPDATES   │   SYSTEM ALERTS      │
└──────────────────┴──────────────────────┘
```

### Drug Management Page
```
┌─────────────────────────────────────────┐
│ [SEARCH] [FILTER]      [EXPORT] [ADD]   │
├─────────────────────────────────────────┤
│                                         │
│              DATA TABLE                 │
│                                         │
├─────────────────────────────────────────┤
│ Showing X of Y           [PAGINATION]   │
└─────────────────────────────────────────┘
```

### Analytics Page
```
┌─────────────────────────────────────────┐
│ [STAT] [STAT] [STAT]                    │
├──────────────────┬──────────────────────┤
│ MISSED SEARCHES  │  TRENDING DRUGS      │
│     (list)       │    (bar chart)       │
├──────────────────┴──────────────────────┤
│         USER FEEDBACK (placeholder)     │
└─────────────────────────────────────────┘
```

### Monetization Page
```
┌─────────────────────────────────────────┐
│ [STAT] [STAT] [STAT]                    │
├──────────────────┬──────────────────────┤
│  ADMOB CONFIG    │  PREMIUM FEATURES    │
│   (form)         │    (toggles)         │
└──────────────────┴──────────────────────┘
```

### Configuration Page
```
┌──────────────────┬──────────────────────┐
│  GLOBAL ALERT    │   FORCE UPDATE       │
│   (textarea)     │    (version input)   │
├──────────────────┴──────────────────────┤
│           MAINTENANCE MODE              │
│         (full-width toggle)             │
└─────────────────────────────────────────┘
```

## Responsive Breakpoints

| Breakpoint | Width | Layout Changes |
|------------|-------|----------------|
| Mobile | <640px | Single column, collapsed sidebar |
| Tablet | 640-1023px | 2 columns, collapsed sidebar |
| Desktop | ≥1024px | Full layout, expanded sidebar |

## Z-Index Layers

| Layer | Z-Index | Elements |
|-------|---------|----------|
| Base | 0 | Main content |
| Sidebar | 40 | Fixed sidebar |
| Header | 30 | Sticky header |
| Modal | 50 | Modal overlays |
| Toast | 50+ | Toast notifications |

## Spacing Consistency

- **Page Padding**: 1.5rem (24px)
- **Card Padding**: 1.5rem (24px)
- **Section Gap**: 1.5rem (24px)
- **Element Gap**: 1rem (16px)
- **Inline Gap**: 0.75rem (12px)

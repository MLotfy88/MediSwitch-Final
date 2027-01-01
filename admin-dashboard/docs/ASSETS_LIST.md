# MediSwitch Assets List

## Icons (Lucide React)

All icons are sourced from [Lucide Icons](https://lucide.dev/) - a clean, consistent icon library.

### Navigation Icons
| Icon | Component | Usage |
|------|-----------|-------|
| `LayoutDashboard` | Dashboard | Dashboard nav item |
| `Pill` | Drug Management | Drug management nav item |
| `BarChart3` | Analytics | Analytics nav item |
| `DollarSign` | Monetization | Monetization nav item |
| `Settings` | Configuration | Configuration nav item |
| `ChevronLeft` | Collapse | Collapse sidebar |
| `ChevronRight` | Expand | Expand sidebar |
| `LogOut` | Logout | Logout button |

### Action Icons
| Icon | Component | Usage |
|------|-----------|-------|
| `Search` | Search | Search functionality |
| `Plus` | Add | Add new items |
| `Filter` | Filter | Filter data |
| `Download` | Export | Export/download data |
| `Edit2` | Edit | Edit item |
| `Eye` | Show | Show/visible state |
| `EyeOff` | Hide | Hide/hidden state |
| `Trash2` | Delete | Delete item |
| `Save` | Save | Save changes |
| `Send` | Send | Send alert |
| `MoreVertical` | More | More options menu |

### Status Icons
| Icon | Component | Usage |
|------|-----------|-------|
| `AlertCircle` | Alert | General alerts |
| `AlertTriangle` | Warning | Warning alerts |
| `AlertOctagon` | Critical | Critical/emergency |
| `CheckCircle` | Success | Success state |
| `Info` | Information | Info tooltips |
| `Bell` | Notifications | Notification bell |

### Data Icons
| Icon | Component | Usage |
|------|-----------|-------|
| `Users` | Users | User count |
| `TrendingUp` | Trending | Positive trends |
| `RefreshCw` | Refresh | Refresh/updates |
| `Activity` | Activity | App activity/logo |
| `MousePointerClick` | Clicks | Click metrics |
| `Clock` | Time | Timestamps |
| `ArrowUpRight` | External | External links |

### UI Icons
| Icon | Component | Usage |
|------|-----------|-------|
| `Moon` | Dark Mode | Dark theme toggle |
| `Sun` | Light Mode | Light theme toggle |
| `Lock` | Password | Password input |

## Custom Illustrations

Currently, no custom illustrations are required. The UI relies on:
1. Lucide icons for all iconography
2. Recharts for data visualization
3. CSS gradients for decorative elements

## Logo

The MediSwitch logo is represented by the `Activity` icon from Lucide with a gradient background:

```jsx
<div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center glow-primary">
  <Activity className="w-5 h-5 text-primary-foreground" />
</div>
```

### Logo Variants
- **Full Logo**: Icon + "MediSwitch" text + "Admin Console" subtitle
- **Icon Only**: Used in collapsed sidebar state
- **Login Logo**: Larger variant (w-16 h-16) with glow effect

## Chart Colors

For Recharts visualizations:
| Variable | HSL | Usage |
|----------|-----|-------|
| `--chart-1` | `210 100% 50%` | Primary data series (blue) |
| `--chart-2` | `173 80% 40%` | Secondary data series (teal) |
| `--chart-3` | `142 76% 36%` | Success/positive (green) |
| `--chart-4` | `38 92% 50%` | Warning (amber) |
| `--chart-5` | `0 84% 60%` | Destructive (red) |

## Background Effects

Decorative blur circles used on login page:
```css
.bg-effect-primary {
  width: 24rem;
  height: 24rem;
  background: hsl(var(--primary) / 0.1);
  border-radius: 9999px;
  filter: blur(48px);
}

.bg-effect-accent {
  width: 24rem;
  height: 24rem;
  background: hsl(var(--accent) / 0.1);
  border-radius: 9999px;
  filter: blur(48px);
}
```

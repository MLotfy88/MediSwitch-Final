# MediSwitch Design System

## Color Palette

### Primary Colors
| Name | HSL | Hex (Approx) | Usage |
|------|-----|--------------|-------|
| Primary | `210 100% 45%` | #0073E6 | Main brand color, buttons, links |
| Primary Foreground | `0 0% 100%` | #FFFFFF | Text on primary surfaces |
| Accent | `173 80% 40%` | #14B8A6 | Secondary highlights, charts |
| Accent Foreground | `0 0% 100%` | #FFFFFF | Text on accent surfaces |

### Surface Colors (Dark Theme)
| Name | HSL | Usage |
|------|-----|-------|
| Background | `222 47% 6%` | Main app background |
| Card | `222 47% 9%` | Card backgrounds |
| Muted | `217 33% 17%` | Secondary surfaces |
| Border | `217 33% 17%` | Borders, dividers |
| Input | `217 33% 20%` | Input backgrounds |

### Semantic Colors
| Name | HSL | Usage |
|------|-----|-------|
| Success | `142 76% 36%` | Positive indicators |
| Warning | `38 92% 50%` | Warnings, caution |
| Destructive | `0 72% 51%` | Errors, delete actions |

### Sidebar Colors
| Name | HSL | Usage |
|------|-----|-------|
| Sidebar Background | `222 47% 5%` | Sidebar bg |
| Sidebar Foreground | `220 14% 96%` | Sidebar text |
| Sidebar Accent | `217 33% 12%` | Hover states |

## Typography

### Font Family
- **Sans-serif**: Inter (Primary)
- **Monospace**: JetBrains Mono (Code, IDs, timestamps)

### Font Scale
| Element | Size | Weight | Tracking |
|---------|------|--------|----------|
| H1 | 2rem (32px) | 700 | -0.02em |
| H2 | 1.5rem (24px) | 600 | -0.01em |
| H3 | 1.25rem (20px) | 600 | -0.01em |
| Body | 1rem (16px) | 400 | 0 |
| Small | 0.875rem (14px) | 400 | 0 |
| XS | 0.75rem (12px) | 500 | 0.05em |

## Component Specifications

### Buttons
```css
/* Primary Button */
.btn-primary {
  background: hsl(var(--primary));
  color: hsl(var(--primary-foreground));
  padding: 0.625rem 1.5rem;
  border-radius: 0.5rem;
  font-weight: 500;
  transition: all 0.2s;
}
.btn-primary:hover {
  background: hsl(var(--primary) / 0.9);
  box-shadow: 0 10px 30px -10px hsl(var(--primary) / 0.25);
}

/* Secondary Button */
.btn-secondary {
  background: hsl(var(--secondary));
  color: hsl(var(--secondary-foreground));
  padding: 0.625rem 1.5rem;
  border-radius: 0.5rem;
}

/* Ghost Button */
.btn-ghost {
  background: transparent;
  color: hsl(var(--foreground));
  padding: 0.5rem 1rem;
  border-radius: 0.5rem;
}
.btn-ghost:hover {
  background: hsl(var(--muted));
}
```

### Cards
```css
.glass-card {
  background: hsl(var(--card) / 0.8);
  backdrop-filter: blur(24px);
  border: 1px solid hsl(var(--border) / 0.5);
  border-radius: 0.75rem;
  box-shadow: 0 10px 40px -10px rgba(0, 0, 0, 0.3);
}

.stat-card {
  /* Extends glass-card */
  padding: 1.5rem;
  transition: all 0.3s;
}
.stat-card:hover {
  box-shadow: 0 20px 50px -10px rgba(0, 0, 0, 0.4);
  border-color: hsl(var(--primary) / 0.3);
}
```

### Input Fields
```css
.input-field {
  background: hsl(var(--input));
  border: 1px solid hsl(var(--border));
  border-radius: 0.5rem;
  padding: 0.625rem 1rem;
  color: hsl(var(--foreground));
  transition: all 0.2s;
}
.input-field:focus {
  outline: none;
  ring: 2px hsl(var(--primary) / 0.5);
  border-color: hsl(var(--primary));
}
```

### Badges
```css
.badge {
  display: inline-flex;
  align-items: center;
  padding: 0.125rem 0.625rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
}
.badge-success { background: hsl(142 76% 36% / 0.1); color: hsl(142 76% 36%); }
.badge-warning { background: hsl(38 92% 50% / 0.1); color: hsl(38 92% 50%); }
.badge-destructive { background: hsl(0 72% 51% / 0.1); color: hsl(0 72% 51%); }
.badge-primary { background: hsl(210 100% 50% / 0.1); color: hsl(210 100% 50%); }
```

### Navigation Links
```css
.nav-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  color: hsl(var(--sidebar-foreground) / 0.7);
  transition: all 0.2s;
}
.nav-link:hover {
  background: hsl(var(--sidebar-accent));
  color: hsl(var(--sidebar-foreground));
}
.nav-link.active {
  background: hsl(var(--primary) / 0.1);
  color: hsl(var(--primary));
  font-weight: 500;
}
```

## Shadows
```css
--shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.05);
--shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
--shadow-lg: 0 10px 30px -10px rgba(0, 0, 0, 0.3);
--shadow-xl: 0 20px 50px -10px rgba(0, 0, 0, 0.4);
--glow-primary: 0 0 40px -10px hsl(var(--primary) / 0.4);
```

## Animations
```css
/* Fade In */
@keyframes fade-in {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Scale In */
@keyframes scale-in {
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
}

/* Slide In Left */
@keyframes slide-in-left {
  from { opacity: 0; transform: translateX(-20px); }
  to { opacity: 1; transform: translateX(0); }
}

/* Usage */
.animate-fade-in { animation: fade-in 0.5s ease-out forwards; }
.animate-scale-in { animation: scale-in 0.3s ease-out forwards; }
.animate-slide-in-left { animation: slide-in-left 0.3s ease-out forwards; }
```

## Spacing Scale
| Token | Value |
|-------|-------|
| space-1 | 0.25rem (4px) |
| space-2 | 0.5rem (8px) |
| space-3 | 0.75rem (12px) |
| space-4 | 1rem (16px) |
| space-5 | 1.25rem (20px) |
| space-6 | 1.5rem (24px) |
| space-8 | 2rem (32px) |

## Border Radius
| Token | Value |
|-------|-------|
| radius-sm | 0.25rem |
| radius-md | 0.5rem |
| radius-lg | 0.75rem |
| radius-xl | 1rem |
| radius-2xl | 1.5rem |
| radius-full | 9999px |

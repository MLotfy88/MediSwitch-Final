import { cn } from "@/lib/utils";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Database,
  DollarSign,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  Pill,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Target,
  Users
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";

const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Drug Master", href: "/drugs", icon: Pill },
  { name: "Ads Control Center", href: "/ads", icon: Megaphone },
  { name: "Campaign Commander", href: "/campaigns", icon: Target },
  { name: "Monetization 2.0", href: "/monetization", icon: DollarSign },
  { name: "User Intelligence", href: "/user-intelligence", icon: Users },
  { name: "Subscriptions", href: "/subscriptions", icon: CreditCard },
  { name: "Subscription Plans", href: "/subscription-plans", icon: ShoppingBag },
  { name: "Analytics Pro", href: "/analytics", icon: BarChart3 },
  { name: "Feedback Hub", href: "/feedback", icon: MessageSquare },
  { name: "System Watch", href: "/system", icon: ShieldCheck },
  { name: "Database Explorer", href: "/database", icon: Database },
  { name: "Configuration", href: "/configuration", icon: Settings },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setCollapsed(true);
      } else {
        setCollapsed(false);
      }
    };

    // Initial check
    handleResize();

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <>
      {/* Mobile Overlay/Backdrop */}
      {!collapsed && (
        <div
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-30 lg:hidden animate-in fade-in duration-200"
          onClick={() => setCollapsed(true)}
        />
      )}

      <aside
        className={cn(
          "fixed left-0 top-0 z-40 h-screen bg-card border-r border-border transition-all duration-300 flex flex-col",
          collapsed ? "w-20 lg:w-20" : "w-64"
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-6 py-6 border-b border-border">
          <img
            src="/logo.png"
            alt="MediSwitch"
            className="w-10 h-10 rounded-xl glow-primary object-contain bg-background"
          />
          {!collapsed && (
            <div className="animate-fade-in">
              <h1 className="font-bold text-foreground text-lg tracking-tight">
                MediSwitch
              </h1>
              <p className="text-xs text-muted-foreground">Admin Console</p>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-6 space-y-1 overflow-y-auto scrollbar-thin">
          {navigation.map((item, index) => {
            const isActive = location.pathname === item.href;
            return (
              <NavLink
                key={item.name}
                to={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-lg text-muted-foreground transition-all duration-200 hover:bg-muted hover:text-foreground",
                  isActive && "bg-primary/10 text-primary font-medium",
                  collapsed && "justify-center px-3"
                )}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <item.icon className={cn("w-5 h-5 flex-shrink-0", isActive && "text-primary")} />
                {!collapsed && (
                  <span className="truncate">{item.name}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="px-3 py-4 border-t border-border space-y-1">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg text-muted-foreground transition-all duration-200 hover:bg-muted hover:text-foreground w-full",
              collapsed && "justify-center px-3"
            )}
          >
            {collapsed ? (
              <ChevronRight className="w-5 h-5" />
            ) : (
              <>
                <ChevronLeft className="w-5 h-5" />
                <span>Collapse</span>
              </>
            )}
          </button>
          <button
            onClick={() => {
              localStorage.removeItem("admin_key");
              window.location.href = "/login";
            }}
            className={cn(
              "flex items-center gap-3 px-4 py-3 rounded-lg text-destructive/70 transition-all duration-200 hover:text-destructive hover:bg-destructive/10 w-full",
              collapsed && "justify-center px-3"
            )}
          >
            <LogOut className="w-5 h-5" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>
    </>
  );
}

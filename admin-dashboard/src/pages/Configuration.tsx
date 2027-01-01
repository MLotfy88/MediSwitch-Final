import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  AlertOctagon,
  Bell,
  CheckCircle,
  Info,
  RefreshCw,
  Save,
  Send,
} from "lucide-react";
import { useEffect, useState } from "react";

export default function Configuration() {
  const [alertMessage, setAlertMessage] = useState("");
  const [minVersion, setMinVersion] = useState("");
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [loading, setLoading] = useState(true);

  // Badge Configuration
  const [newDrugsLimit, setNewDrugsLimit] = useState(250);
  const [popularDrugsLimit, setPopularDrugsLimit] = useState(500);

  // Fetch Config
  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const config = await api.getConfig();
        if (config) {
          if (config.global_alert_message) setAlertMessage(config.global_alert_message);
          if (config.min_supported_version) setMinVersion(config.min_supported_version);
          if (config.maintenance_mode) setMaintenanceMode(config.maintenance_mode === 'true');
        }

        // Fetch Badge Config
        const badgeConfig = await api.getBadgeConfig();
        setNewDrugsLimit(badgeConfig.newDrugsLimit);
        setPopularDrugsLimit(badgeConfig.popularDrugsLimit);
      } catch (e) {
        console.error("Config fetch error:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, []);

  const saveConfigValue = async (key: string, value: string) => {
    try {
      await api.updateConfig({ [key]: value });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (e) {
      console.error(`Failed to save ${key}`, e);
      alert("Failed to save setting");
    }
  };

  const sendAlert = () => {
    saveConfigValue('global_alert_message', alertMessage);
  };

  const updateMinVersion = () => {
    saveConfigValue('min_supported_version', minVersion);
  };

  const toggleMaintenance = () => {
    const newValue = !maintenanceMode;
    setMaintenanceMode(newValue);
    saveConfigValue('maintenance_mode', String(newValue));
  };

  const saveBadgeConfig = async () => {
    try {
      await api.updateBadgeConfig(newDrugsLimit, popularDrugsLimit);
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (e) {
      console.error("Failed to save badge config", e);
      alert("Failed to save badge configuration");
    }
  };


  return (
    <DashboardLayout
      title="App Configuration"
      subtitle="Remote control of your app instance"
    >
      {/* Success Toast */}
      {showSuccess && (
        <div className="fixed top-6 right-6 z-50 glass-card rounded-xl p-4 flex items-center gap-3 animate-slide-in-left border-success/30 border">
          <CheckCircle className="w-5 h-5 text-success" />
          <span className="text-foreground font-medium">Settings saved successfully!</span>
        </div>
      )}

      {loading ? (
        <div className="text-center p-12 text-muted-foreground">Loading configuration...</div>
      ) : (

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Global Alert */}
          <div className="glass-card rounded-xl p-6 opacity-0 animate-fade-in" style={{ animationDelay: "100ms" }}>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Bell className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Global Alert</h3>
                <p className="text-sm text-muted-foreground">Broadcast message to all users</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Alert Message</label>
                <textarea
                  value={alertMessage}
                  onChange={(e) => setAlertMessage(e.target.value)}
                  className="input-field w-full h-32 resize-none"
                  placeholder="e.g., Server maintenance scheduled for tonight at 10 PM..."
                />
                <p className="text-xs text-muted-foreground">
                  {alertMessage.length}/200 characters
                </p>
              </div>

              {/* Preview */}
              {alertMessage && (
                <div className="p-4 rounded-xl bg-primary/5 border border-primary/20">
                  <p className="text-xs text-muted-foreground mb-2">Preview</p>
                  <div className="flex items-start gap-3 p-3 rounded-lg bg-primary/10">
                    <Bell className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-foreground">{alertMessage}</p>
                  </div>
                </div>
              )}

              <button
                onClick={sendAlert}
                disabled={!alertMessage.trim()}
                className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
                Save Alert Message
              </button>
            </div>
          </div>

          {/* Force Update */}
          <div className="glass-card rounded-xl p-6 opacity-0 animate-fade-in" style={{ animationDelay: "200ms" }}>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-accent/10 flex items-center justify-center">
                <RefreshCw className="w-5 h-5 text-accent" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Force Update</h3>
                <p className="text-sm text-muted-foreground">Set minimum supported version</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">
                  Minimum Supported Version
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={minVersion}
                    onChange={(e) => setMinVersion(e.target.value)}
                    className="input-field w-full font-mono"
                    placeholder="e.g., 2.4.0"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Users with versions below this will be prompted to update
                </p>
              </div>

              {/* Version Stats */}
              <div className="space-y-3 p-4 rounded-xl bg-muted/30">
                <p className="text-sm font-medium text-foreground">Current User Distribution</p>
                <div className="text-xs text-muted-foreground text-center py-2">
                  Analytics data not available
                </div>
              </div>

              <button
                onClick={updateMinVersion}
                className="btn-primary w-full flex items-center justify-center gap-2">
                <Save className="w-4 h-4" />
                Update Minimum Version
              </button>
            </div>
          </div>

          {/* Maintenance Mode */}
          <div className="lg:col-span-2 glass-card rounded-xl p-6 opacity-0 animate-fade-in" style={{ animationDelay: "300ms" }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className={cn(
                    "w-10 h-10 rounded-xl flex items-center justify-center",
                    maintenanceMode ? "bg-destructive/10" : "bg-muted"
                  )}
                >
                  <AlertOctagon
                    className={cn(
                      "w-5 h-5",
                      maintenanceMode ? "text-destructive" : "text-muted-foreground"
                    )}
                  />
                </div>
                <div>
                  <h3 className="font-semibold text-foreground">Maintenance Mode</h3>
                  <p className="text-sm text-muted-foreground">
                    {maintenanceMode
                      ? "App is showing maintenance screen"
                      : "App is operating normally"}
                  </p>
                </div>
              </div>

              <button
                onClick={toggleMaintenance}
                className={cn(
                  "px-6 py-3 rounded-xl font-medium transition-all duration-200",
                  maintenanceMode
                    ? "bg-success text-success-foreground hover:bg-success/90"
                    : "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                )}
              >
                {maintenanceMode ? "Disable Maintenance" : "Enable Maintenance"}
              </button>
            </div>

            {maintenanceMode && (
              <div className="mt-6 p-4 rounded-xl bg-destructive/5 border border-destructive/20 animate-fade-in">
                <div className="flex items-start gap-3">
                  <AlertOctagon className="w-5 h-5 text-destructive flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-foreground">Maintenance Mode Active</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      All users will see a maintenance screen and cannot access the app. This is
                      typically used for emergency situations or major database migrations.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {!maintenanceMode && (
              <div className="mt-6 p-4 rounded-xl bg-muted/30 flex items-start gap-3">
                <Info className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                <p className="text-sm text-muted-foreground">
                  Enabling maintenance mode will immediately block all users from accessing the app.
                  Use this feature sparingly and only for critical maintenance tasks.
                </p>
              </div>
            )}
          </div>

          {/* Badge Configuration */}
          <div className="lg:col-span-2 glass-card rounded-xl p-6 opacity-0 animate-fade-in" style={{ animationDelay: "400ms" }}>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                <svg className="w-5 h-5 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                </svg>
              </div>
              <div>
                <h3 className="font-semibold text-foreground">Badge Configuration</h3>
                <p className="text-sm text-muted-foreground">Control NEW and POPULAR badge counts</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* NEW Drugs Limit */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="px-2 py-0.5 rounded text-xs font-medium bg-green-500/10 text-green-600 dark:text-green-400">
                    NEW
                  </div>
                  <label className="text-sm font-medium text-foreground">
                    New Drugs Count
                  </label>
                </div>
                <input
                  type="number"
                  value={newDrugsLimit}
                  onChange={(e) => setNewDrugsLimit(Math.max(10, Math.min(1000, parseInt(e.target.value) || 10)))}
                  min="10"
                  max="1000"
                  className="input-field w-full font-mono text-lg"
                />
                <p className="text-xs text-muted-foreground">
                  Number of newest drugs to show NEW badge (10-1000)
                </p>
                <div className="p-3 rounded-lg bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Current: {newDrugsLimit} drugs</p>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-green-500 transition-all duration-300"
                      style={{ width: `${(newDrugsLimit / 1000) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* POPULAR Drugs Limit */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="px-2 py-0.5 rounded text-xs font-medium bg-orange-500/10 text-orange-600 dark:text-orange-400">
                    POPULAR
                  </div>
                  <label className="text-sm font-medium text-foreground">
                    Popular Drugs Count
                  </label>
                </div>
                <input
                  type="number"
                  value={popularDrugsLimit}
                  onChange={(e) => setPopularDrugsLimit(Math.max(50, Math.min(2000, parseInt(e.target.value) || 50)))}
                  min="50"
                  max="2000"
                  className="input-field w-full font-mono text-lg"
                />
                <p className="text-xs text-muted-foreground">
                  Number of top visited drugs to show POPULAR badge (50-2000)
                </p>
                <div className="p-3 rounded-lg bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Current: {popularDrugsLimit} drugs</p>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <div
                      className="h-full bg-orange-500 transition-all duration-300"
                      style={{ width: `${(popularDrugsLimit / 2000) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Info & Save Button */}
            <div className="mt-6 p-4 rounded-xl bg-muted/30 flex items-start gap-3">
              <Info className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-muted-foreground">
                  Total drugs in database: ~25,500. Changes will be applied immediately to all connected apps.
                </p>
              </div>
            </div>

            <button
              onClick={saveBadgeConfig}
              className="btn-primary w-full mt-4 flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              Save Badge Configuration
            </button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

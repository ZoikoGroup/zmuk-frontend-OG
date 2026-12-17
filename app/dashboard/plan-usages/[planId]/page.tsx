"use client";

import { useState } from "react";
import { FaMobileAlt, FaWifi, FaPhoneAlt, FaRegCommentDots } from "react-icons/fa";

import Link from "next/link";


// ---------- Types ----------
interface UsageBlock {
  used: string | number;
  remaining: string | number;
  total: string | number;
  pct: number;
  isData: boolean;
}

interface UsageState {
  usageBlocks: Record<string, UsageBlock>;
  autoRenew: boolean;
  usageAlerts: boolean;
  billingCycle: string;
}

// ---------- Title map ----------
const titleMap: Record<string, string> = {
  domestic_voice: "Domestic Voice",
  international_voice: "International Voice",
  domestic_text: "Domestic Texts",
  international_text: "International Texts",
  domestic_data: "Domestic Data",
  roaming_data: "Roaming Data",
};

// ---------- Component ----------
export default function PlanUsagesPage() {
  const [usage, setUsage] = useState<UsageState>({
    usageBlocks: {},
    autoRenew: true,
    usageAlerts: true,
    billingCycle: "",
  });

  return (
    <div className="flex flex-col min-h-screen">
      <main className="grow dark:bg-gray-900 dark:text-white bg-gray-100 py-8 px-4">
        <div className="max-w-5xl mx-auto">

          {(
            <>
              {/* Usage Header */}
              <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-3">
                  <h4 className="text-xl font-bold">Current Usage Overview</h4>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFF1F2] text-[#E01C5B] border border-[#FECDD3]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E01C5B] animate-pulse" />
                    Coming Soon
                  </span>
                </div>
                <span className="text-sm text-gray-500">{usage.billingCycle}</span>
              </div>

              {/* Usage Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-6">
                {Object.entries(usage.usageBlocks).map(([key, item]) => {
                  let Icon = FaMobileAlt;
                  let unit = "";
                  if (key.includes("voice")) { Icon = FaPhoneAlt; unit = "Minutes"; }
                  else if (key.includes("text")) { Icon = FaRegCommentDots; unit = "SMS"; }
                  else if (key.includes("data")) { Icon = FaWifi; unit = Number(item.total) < 1 ? "MB" : "GB"; }

                  let usedLabel: string | number = item.used;
                  let totalLabel: string | number = item.total;
                  let remainingLabel: string | number = item.remaining;
                  if (item.isData && Number(item.total) < 1) {
                    usedLabel = (Number(item.used) * 1024).toFixed(0);
                    totalLabel = (Number(item.total) * 1024).toFixed(0);
                    remainingLabel = (Number(item.remaining) * 1024).toFixed(0);
                  }

                  return (
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-5 flex flex-col" key={key}>
                      <div className="flex items-center gap-3 mb-3">
                        <div className="text-green-500 text-xl">
                          <Icon />
                        </div>
                        <h6 className="font-semibold mb-0">{titleMap[key] || key}</h6>
                      </div>

                      <div className="mb-2">
                        <span className="text-2xl font-bold">{usedLabel}</span>
                        <span className="text-gray-400 text-sm"> / {totalLabel} {unit}</span>
                      </div>

                      <div className="w-full bg-gray-200 rounded-full h-2 mb-1">
                        <div
                          className={`h-2 rounded-full ${
                            item.pct > 90 ? "bg-red-500" : item.pct > 70 ? "bg-yellow-400" : "bg-green-500"
                          }`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>

                      <div className="flex justify-between text-xs text-gray-400 mt-1">
                        <span>{item.pct}% used</span>
                        <span>{remainingLabel} {unit} remaining</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Plan Preferences */}
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 mb-6">
                <h5 className="font-semibold text-base mb-4">Plan Preferences</h5>

                {/* Auto Renewal */}
                <div className="flex justify-between items-start border-b pb-4 mb-4">
                  <div>
                    <h6 className="font-semibold mb-1">Auto Renewal</h6>
                    <p className="text-gray-400 text-sm mb-1">Automatically renew your plan when it expires</p>
                    <p className="text-sm text-green-600">
                      {usage.autoRenew ? "Enabled - Your plan will renew automatically" : "Disabled - Your plan will not auto renew"}
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer ml-3 shrink-0">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={usage.autoRenew}
                      onChange={() => setUsage((p) => ({ ...p, autoRenew: !p.autoRenew }))}
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-green-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                  </label>
                </div>

                {/* Usage Alerts */}
                <div className="flex justify-between items-start">
                  <div>
                    <h6 className="font-semibold mb-1">Usage Alerts</h6>
                    <p className="text-gray-400 text-sm mb-1">Get notified when approaching your plan limits</p>
                    <p className="text-sm text-green-600">
                      {usage.usageAlerts ? "Alerts at 80% and 95% usage" : "Alerts disabled"}
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer ml-3 shrink-0">
                    <input
                      type="checkbox"
                      className="sr-only peer"
                      checked={usage.usageAlerts}
                      onChange={() => setUsage((p) => ({ ...p, usageAlerts: !p.usageAlerts }))}
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-green-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                  </label>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6">
                <h5 className="font-semibold text-base mb-4">Quick Actions</h5>
                <div className="flex gap-3 flex-wrap">
                  
                  <Link className="px-3 py-1.5 bg-green-600 text-white text-sm rounded-md hover:bg-green-700 transition-colors"
                                        href="/sim-only-plans"
                                      >
                                        Upgrade Plan
                    </Link>

                  <Link className="px-3 py-1.5 border border-green-600 text-green-600 text-sm rounded-md hover:bg-green-50 transition-colors"
                    href="/top-up-plans"
                  >
                    Buy More Data
                  </Link>
                  <button
                    className="px-3 py-1.5 border border-gray-300 text-gray-700 text-sm rounded-md hover:bg-gray-50 transition-colors"
                    onClick={() => window.history.back()}
                  >
                    ← Back
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
"use client";

import { useState } from "react";
import { FaSimCard, FaMobileAlt, FaDatabase } from "react-icons/fa";
import Link from "next/link";

// ---------- Types ----------
interface Device {
  label: string;
  note: string;
  status: string;
  simType: string;
  phoneNumber: string;
  dataUsed: string;
  dataTotal: string;
}

// ---------- Component ----------
export default function DevicesPage() {
  const [devices] = useState<Device[]>([]);
  const loading = false;

  const handlePauseDevice = (device: Device): void => {
    alert(`Pausing ${device.label}...`);
  };

  const getDataPct = (used: string, total: string): number => {
    const u = parseFloat(used);
    const t = parseFloat(total);
    if (!t || isNaN(u) || isNaN(t)) return 0;
    return Math.min(Math.round((u / t) * 100), 100);
  };

  return (
    <div className="flex flex-col min-h-screen">
      <main className="grow dark:bg-gray-900 dark:text-white bg-gray-100 py-8 px-4">
        <div className="max-w-5xl mx-auto">

          {/* Loading */}
          {loading && (
            <div className="flex justify-center py-10">
              <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" role="status">
                <span className="sr-only">Loading...</span>
              </div>
            </div>
          )}

          {/* Devices */}
          {!loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {devices.map((d, i) => (
                <div key={i} className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 flex flex-col">

                  {/* Header */}
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <strong>{d.label}</strong>
                      <p className="text-gray-400 text-xs mb-0">{d.note}</p>
                    </div>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                      d.status === "Active"
                        ? "bg-green-600 text-white"
                        : "bg-yellow-400 text-gray-800"
                    }`}>
                      {d.status}
                    </span>
                  </div>

                  {/* Info */}
                  <div className="text-sm text-gray-600 dark:text-gray-300 space-y-1 mb-3">
                    <p className="mb-1 flex items-center gap-2">
                      <FaSimCard className="text-green-500 shrink-0" />
                      <strong>SIM Type:</strong> {d.simType}
                    </p>
                    <p className="mb-1 flex items-center gap-2">
                      <FaMobileAlt className="text-green-500 shrink-0" />
                      <strong>Phone Number:</strong> {d.phoneNumber}
                    </p>
                    <p className="mb-2 flex items-center gap-2">
                      <FaDatabase className="text-green-500 shrink-0" />
                      <strong>Data Used:</strong> {d.dataUsed} / {d.dataTotal}
                    </p>

                    {/* Data bar */}
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-green-500 h-2 rounded-full"
                        style={{ width: `${getDataPct(d.dataUsed, d.dataTotal)}%` }}
                      />
                    </div>
                  </div>

                  <button
                    className="w-full mt-auto px-3 py-2 border border-green-600 text-green-600 text-sm rounded-md hover:bg-green-50 transition-colors"
                    onClick={() => handlePauseDevice(d)}
                  >
                    Pause Device
                  </button>
                </div>
              ))}

              {/* Add Device */}
              <div className="col-span-full mt-2">
                <Link href="/dashboard/add-device/">
                  <button className="w-full px-4 py-2 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 transition-colors">
                    + Add New Device
                  </button>
                </Link>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  );
}
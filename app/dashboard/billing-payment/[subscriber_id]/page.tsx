"use client";

import { useState } from "react";

// ---------- Types ----------
interface Bill {
  id: string | number;
  period: string;
  amount: string;
  due: string;
  status: string;
  attachmentUrl?: string;
}

interface BillingData {
  bills: Bill[];
  currentBalance: string;
  daysLeft: number;
  recentSummary: string;
  billingAlerts: string[];
}

// ---------- Component ----------
export default function BillingPaymentPage() {
  const [billingData] = useState<BillingData>({
    bills: [],
    currentBalance: "$0.00",
    daysLeft: 0,
    recentSummary: "$0.00",
    billingAlerts: ["No billing statements found"],
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const BILLS_PER_PAGE = 5;

  // ---------- Pagination ----------
  const totalPages = Math.ceil(billingData.bills.length / BILLS_PER_PAGE);
  const currentBills = billingData.bills.slice(
    (currentPage - 1) * BILLS_PER_PAGE,
    currentPage * BILLS_PER_PAGE
  );
  const handlePageChange = (page: number): void => {
    if (page >= 1 && page <= totalPages) setCurrentPage(page);
  };

  // ---------- Derived ----------
  const currentPlanName = "N/A";
  const currentPlanId = "N/A";

  // ---------- Render ----------
  return (
    <div className="flex flex-col min-h-screen">
      <main className="grow dark:bg-gray-900 bg-gray-100 py-8 px-4">
        <div className="max-w-6xl mx-auto">

          {(
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">

                {/* Current Balance */}
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-5">
                  <h6 className="text-gray-400 mb-1 text-sm">Current Balance</h6>
                  <h4 className="font-bold text-2xl mb-1">{billingData.currentBalance}</h4>
                  <p className="text-gray-400 text-sm mb-4">
                    {billingData.daysLeft} days left ({currentPlanName})
                  </p>
                  <button
                    className="w-full px-4 py-2 bg-green-600 text-white rounded-md font-medium hover:bg-green-700 transition-colors"
                    onClick={() => alert(`Pay Now clicked for plan ${currentPlanId}`)}
                  >
                    Pay Now
                  </button>
                </div>

                {/* Recent Summary */}
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-5">
                  <h6 className="text-gray-400 mb-1 text-sm">Recent Summary</h6>
                  <h4 className="font-bold text-2xl mb-1">{billingData.recentSummary}</h4>
                  <p className="text-green-600 text-sm">✓ Last payment successful</p>
                </div>

                {/* Billing Alerts */}
                <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-5">
                  <h6 className="text-gray-400 mb-2 text-sm">Billing Alerts</h6>
                  {billingData.billingAlerts.length > 0 ? (
                    billingData.billingAlerts.map((alert, i) => (
                      <p key={i} className="text-sm mb-1 text-yellow-600">⚠️ {alert}</p>
                    ))
                  ) : (
                    <p className="text-green-600 text-sm mb-0">✓ No pending alerts</p>
                  )}
                </div>
              </div>

              {/* Bill History */}
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-5">
                <h6 className="font-bold mb-4">Bill History</h6>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="bg-gray-100 dark:bg-gray-700">
                        <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-xs">#</th>
                        <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-xs">Service Period</th>
                        <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-xs">Amount</th>
                        <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-xs">Due Date</th>
                        <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-xs">Status</th>
                        <th className="px-4 py-3 font-semibold text-gray-500 uppercase text-xs">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentBills.length > 0 ? (
                        currentBills.map((bill, i) => (
                          <tr key={i} className="border-b border-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                            <td className="px-4 py-3">{bill.id}</td>
                            <td className="px-4 py-3">{bill.period}</td>
                            <td className="px-4 py-3">{bill.amount}</td>
                            <td className="px-4 py-3">{bill.due}</td>
                            <td className="px-4 py-3">
                              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                                bill.status?.toLowerCase() === "paid"
                                  ? "bg-green-600 text-white"
                                  : "bg-yellow-400 text-gray-800"
                              }`}>
                                {bill.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <span className="text-gray-400 text-sm">N/A</span>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={6} className="text-center text-gray-400 py-4">
                            <div className="py-2 flex flex-col items-center justify-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FFF1F2] text-[#E01C5B] border border-[#FECDD3]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#E01C5B] animate-pulse" />
                                Coming Soon
                              </span>
                              <span className="text-xs text-gray-500">
                                Itemised bills and download attachments will appear here once generated.
                              </span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex justify-center items-center gap-3 mt-4">
                    <button
                      className="px-3 py-1.5 border border-green-600 text-green-600 text-sm rounded-md hover:bg-green-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </button>
                    <span className="text-sm text-gray-500">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      className="px-3 py-1.5 border border-green-600 text-green-600 text-sm rounded-md hover:bg-green-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
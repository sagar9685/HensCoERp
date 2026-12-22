import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import Login from "./component/Login";
import Dashboard from "./pages/DashBoard";
import UserPage from "./pages/HomePage"; //
import ProtectedRoute from "./component/ProtectedRoute";
import "react-toastify/dist/ReactToastify.css";
import UserDataTable from "./component/user/UserDataCash/UserDataTable";
import UserForm from "./component/user/UserForm";
import UserChart from "./component/user/UserChart";
import Purchase from "./component/AdminPurchase/Purchase";
import Stock from "./component/user/Stock";
import Customer from "./component/Customer";
import CustomerAnalysis from "./component/CustomerAnalysis";
import ReportPage from "./component/ReportPage";
import ImportArea from "./pages/ImportArea";
import AnalysisDashboard from "./component/AnalysisDashBoard/AnalysisDashboard";
import Support from "./component/Support";
import RejectStock from "./component/user/RejectStock";
import DeliverySummary from "./component/user/DeliverySummary";

import AIAssistant from "./component/AIAssistant";
import ProductionUnit from "./pages/ProductinUnit";
import CustomerReport from "./component/Reports/CustomerReport";
import CustomerLedger from "./component/Reports/CustomerLedger";
import DemoInvoiceForm from "./component/DemoInvoiceForm";
import StockMovementReport from "./component/user/StockMovement";
import DailyProduction from "./component/ProductionDaily/DailyProduction";
import DispatchStock from "./component/ProductionDaily/DispatchStock";
import CurrentStockInventory from "./component/ProductionDaily/CurrentStockInventory";
import ChangePassword from "./component/ChangePassword";
import AdminViewStock from "./component/AdminOrderModal/AdminViewStock";
import HandoverReport from "./component/Reports/HandOverReport";
import NoteList from "./component/AdminOrderModal/NoteList";
import DeliveryPassbook from "./component/DeliveryPassbook/DeliveryPassbook";
import DailyCashReport from "./component/DailyCashReport/DailyCashPassbookReport";
import DeliveryPending from "./component/DeliveryPending/DeliveryPending";

import { useEffect } from "react";
import axios from "axios";

function App() {
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
  useEffect(() => {
    const checkSession = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        return;
      }

      try {
        await axios.get(`${API_BASE_URL}/api/users/session-check`);
      } catch (error) {
        console.log(
          "Session check:",
          error.response?.data?.code || error.message,
        );

        // Yahan logout manually nahi karna.
        // main.jsx interceptor already handle karega.
      }
    };

    // App load hote hi check
    checkSession();

    // Har 5 sec check
    const interval = setInterval(checkSession, 5000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  return (
    <Router>
      <ToastContainer position="top-right" autoClose={2000} />
      <Routes>
        <Route path="/" element={<Login />} />

        {/* Admin dashboard protected */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute adminOnly={true}>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/purchase"
          element={
            <ProtectedRoute adminOnly={true}>
              <Purchase />
            </ProtectedRoute>
          }
        />

        <Route
          path="/customer"
          element={
            <ProtectedRoute adminOnly={true}>
              <Customer />
            </ProtectedRoute>
          }
        />

        <Route
          path="/customer-analysis"
          element={
            <ProtectedRoute adminOnly={true}>
              <CustomerAnalysis />
            </ProtectedRoute>
          }
        />

        <Route
          path="/reports"
          element={
            <ProtectedRoute adminOnly={true}>
              <ReportPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/note"
          element={
            <ProtectedRoute adminOnly={true}>
              <NoteList />
            </ProtectedRoute>
          }
        />

        <Route
          path="/ai-question"
          element={
            <ProtectedRoute adminOnly={true}>
              <AIAssistant />
            </ProtectedRoute>
          }
        />

        <Route
          path="/analysis"
          element={
            <ProtectedRoute adminOnly={true}>
              <AnalysisDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/area-import"
          element={
            <ProtectedRoute adminOnly={true}>
              <ImportArea />
            </ProtectedRoute>
          }
        />

        <Route
          path="/support"
          element={
            <ProtectedRoute adminOnly={true}>
              <Support />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customerReport"
          element={
            <ProtectedRoute adminOnly={true}>
              <CustomerReport />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ledger"
          element={
            <ProtectedRoute adminOnly={true}>
              <CustomerLedger />
            </ProtectedRoute>
          }
        />

        <Route
          path="/demo"
          element={
            <ProtectedRoute adminOnly={true}>
              <DemoInvoiceForm />
            </ProtectedRoute>
          }
        />

        <Route
          path="/password"
          element={
            <ProtectedRoute adminOnly={true}>
              <ChangePassword />
            </ProtectedRoute>
          }
        />

        <Route
          path="/stocks"
          element={
            <ProtectedRoute adminOnly={true}>
              <AdminViewStock />
            </ProtectedRoute>
          }
        />

        {/* Normal production page */}

        <Route
          path="/head"
          element={
            <ProtectedRoute productionOnly={true}>
              <ProductionUnit />
            </ProtectedRoute>
          }
        />

        <Route
          path="/daily"
          element={
            <ProtectedRoute productionOnly={true}>
              <DailyProduction />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dispatch"
          element={
            <ProtectedRoute productionOnly={true}>
              <DispatchStock />
            </ProtectedRoute>
          }
        />
        <Route
          path="/current"
          element={
            <ProtectedRoute productionOnly={true}>
              <CurrentStockInventory />
            </ProtectedRoute>
          }
        />

        {/* Normal user page */}
        <Route
          path="/user"
          element={
            <ProtectedRoute userOnly={true}>
              <UserPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/movement"
          element={
            <ProtectedRoute userOnly={true}>
              <StockMovementReport />
            </ProtectedRoute>
          }
        />

        <Route
          path="/datatable"
          element={
            <ProtectedRoute userOnly={true}>
              <UserDataTable />
            </ProtectedRoute>
          }
        />

        <Route
          path="/userForm"
          element={
            <ProtectedRoute userOnly={true}>
              <UserForm />
            </ProtectedRoute>
          }
        />

        <Route
          path="/chart"
          element={
            <ProtectedRoute userOnly={true}>
              <UserChart />
            </ProtectedRoute>
          }
        />

        <Route
          path="/stock"
          element={
            <ProtectedRoute userOnly={true}>
              <Stock />
            </ProtectedRoute>
          }
        />

        <Route
          path="/rejected-stock"
          element={
            <ProtectedRoute userOnly={true}>
              <RejectStock />
            </ProtectedRoute>
          }
        />

        <Route
          path="/change"
          element={
            <ProtectedRoute userOnly={true}>
              <ChangePassword />
            </ProtectedRoute>
          }
        />

        <Route
          path="/delivery-summary"
          element={
            <ProtectedRoute userOnly={true}>
              <DeliverySummary />
            </ProtectedRoute>
          }
        />

        <Route
          path="/handover"
          element={
            <ProtectedRoute userOnly={true}>
              <HandoverReport />
            </ProtectedRoute>
          }
        />

        <Route
          path="/passbook"
          element={
            <ProtectedRoute userOnly={true}>
              <DeliveryPassbook />
            </ProtectedRoute>
          }
        />

        <Route
          path="/daily-cash-report"
          element={
            <ProtectedRoute userOnly={true}>
              <DailyCashReport />
            </ProtectedRoute>
          }
        />

        <Route
          path="/delivery-pending"
          element={
            <ProtectedRoute userOnly={true}>
              <DeliveryPending />
            </ProtectedRoute>
          }
        />

        {/* Catch all */}
        <Route path="*" element={<Login />} />
      </Routes>
    </Router>
  );
}

export default App;

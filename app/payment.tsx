"use client";

import { useEffect, useState } from "react";
import { CreditCard, Loader2 } from "lucide-react";

declare global {
  interface Window {
    snap: any;
  }
}

interface PaymentProps {
  bookingId: number;
  amount: number;
  customerName: string;
  customerEmail: string;
  onSuccess: () => void;
  onError: (error: string) => void;
  onPending: () => void;
}

export default function Payment({
  bookingId,
  amount,
  customerName,
  customerEmail,
  onSuccess,
  onError,
  onPending,
}: PaymentProps) {
  const [loading, setLoading] = useState(false);
  const [snapLoaded, setSnapLoaded] = useState(false);

  useEffect(() => {
    const snapScript = "https://app.sandbox.midtrans.com/snap/snap.js";
    const clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || "YOUR_CLIENT_KEY";

    if (!clientKey || clientKey === "YOUR_CLIENT_KEY") {
      onError("Client Key tidak dikonfigurasi. Cek .env.local");
      return;
    }

    const script = document.createElement("script");
    script.src = snapScript;
    script.setAttribute("data-client-key", clientKey);
    script.async = true;

    script.onload = () => {
      setSnapLoaded(true);
    };

    script.onerror = () => {
      onError("Gagal memuat payment gateway");
    };

    document.body.appendChild(script);

    return () => {
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, [onError]);

  const getSnapToken = async () => {
    try {
      const response = await fetch("http://localhost:8080/payment/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          booking_id: bookingId,
          amount: amount,
          customer_name: customerName,
          customer_email: customerEmail,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to create payment");
      }

      const data = await response.json();
      return data.snap_token;
    } catch (error: any) {
      throw new Error(error.message || "Terjadi kesalahan saat membuat token pembayaran");
    }
  };

  const handlePayment = async () => {
    if (!snapLoaded) {
      onError("Payment gateway belum siap, silakan refresh halaman");
      return;
    }

    setLoading(true);

    try {
      const snapToken = await getSnapToken();

      if (!snapToken) {
        throw new Error("Snap token is empty");
      }

      window.snap.pay(snapToken, {
        onSuccess: function (result: any) {
          updatePaymentStatus(bookingId, "PAID", result);
          window.location.href = '/?payment=success';
        },
        onPending: function (result: any) {
          updatePaymentStatus(bookingId, "PENDING", result);
          window.location.href = '/?payment=pending';
        },
        onError: function (result: any) {
          updatePaymentStatus(bookingId, "FAILED", result);
          window.location.href = '/?payment=error';
        },
        onClose: function () {
          setLoading(false);
          alert("Pembayaran dibatalkan. Silakan coba lagi jika ingin melanjutkan.");
        },
      });
    } catch (error: any) {
      onError("Terjadi kesalahan saat memproses pembayaran: " + error.message);
      setLoading(false);
    }
  };

  const updatePaymentStatus = async (
    bookingId: number,
    status: string,
    paymentResult: any
  ) => {
    try {
      await fetch("http://localhost:8080/payment/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          booking_id: bookingId,
          payment_status: status,
          payment_id: paymentResult.transaction_id || paymentResult.order_id,
          payment_result: JSON.stringify(paymentResult),
        }),
      });
    } catch (error) {
      console.error("Error updating status:", error);
    }
  };

  return (
    <div className="w-full">
      <button
        onClick={handlePayment}
        disabled={loading || !snapLoaded}
        className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 rounded-xl font-bold text-lg hover:shadow-2xl transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Memproses Pembayaran...
          </>
        ) : !snapLoaded ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            Loading Payment Gateway...
          </>
        ) : (
          <>
            <CreditCard className="w-5 h-5" />
            Bayar Sekarang (Rp {amount.toLocaleString("id-ID")})
          </>
        )}
      </button>

      {!snapLoaded && (
        <p className="text-sm text-gray-500 text-center mt-2">
          Memuat sistem pembayaran...
        </p>
      )}
    </div>
  );
}
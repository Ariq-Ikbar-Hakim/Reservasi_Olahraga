"use client";

import { useState, useEffect } from "react";
import { Calendar, Clock, MapPin, CreditCard, Check, X, Loader2, User, Mail, AlertCircle } from "lucide-react";
import Payment from "./payment";
import { useSearchParams } from "next/navigation";

interface Slot {
  time: string;
  available: boolean;
}

interface Court {
  id: number;
  name: string;
}

export default function PilatesBooking() {
  const searchParams = useSearchParams();
  const [step, setStep] = useState(1);
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [courts, setCourts] = useState<Court[]>([]);
  const [selectedCourt, setSelectedCourt] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [bookingId, setBookingId] = useState<number | null>(null);
  const [amount, setAmount] = useState(150000);
  const [paymentStatus, setPaymentStatus] = useState<string>("");
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");

  useEffect(() => {
    const status = searchParams.get('payment');
    if (status) {
      setPaymentStatus(status);
      if (status === 'success') {
        setBookingSuccess(true);
      } else if (status === 'pending') {
        setError('Pembayaran sedang diproses. Mohon tunggu konfirmasi.');
      } else if (status === 'error') {
        setError('Pembayaran gagal. Silakan coba lagi.');
      }
      setTimeout(() => {
        window.history.replaceState({}, '', '/');
      }, 100);
    }
  }, [searchParams]);

  const validateName = (name: string): boolean => {
    setNameError("");
    
    if (name.length < 5) {
      setNameError("Nama harus minimal 5 huruf");
      return false;
    }

    const nameRegex = /^[a-zA-Z\s]+$/;
    if (!nameRegex.test(name)) {
      setNameError("Nama hanya boleh berisi huruf dan spasi, tidak boleh ada angka atau simbol (@#$%^&* dll)");
      return false;
    }

    return true;
  };

  const validateEmail = (email: string): boolean => {
    setEmailError("");
    
    const emailRegex = /^[a-zA-Z0-9._-]+@gmail\.com$/;
    if (!emailRegex.test(email)) {
      setEmailError("Email harus menggunakan format yang benar dan berakhiran @gmail.com");
      return false;
    }

    return true;
  };

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isConfirmed) return; 
    
    const value = e.target.value;
    setCustomerName(value);
    
    if (value.length > 0) {
      validateName(value);
    } else {
      setNameError("");
    }
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isConfirmed) return; 
    
    const value = e.target.value;
    setCustomerEmail(value);
    
    if (value.length > 0) {
      validateEmail(value);
    } else {
      setEmailError("");
    }
  };

  const fetchSlots = async (selectedDate: string) => {
    if (isConfirmed) {
      setError("Anda tidak dapat mengubah tanggal setelah konfirmasi booking");
      return;
    }
    
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`http://localhost:8080/slots?date=${selectedDate}`);
      if (!res.ok) throw new Error("Failed to fetch slots");
      const data = await res.json();
      setSlots(data.slots);
      setStep(2);
    } catch (err) {
      setError("Gagal memuat slot. Pastikan backend berjalan di port 8080.");
      console.error(err);
    }
    setLoading(false);
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isConfirmed) {
      setError("Anda tidak dapat mengubah tanggal setelah konfirmasi booking");
      return;
    }
    
    const selectedDate = e.target.value;
    setDate(selectedDate);
    setSelectedSlot("");
    setSelectedCourt(null);
    fetchSlots(selectedDate);
  };

  const handleSlotClick = async (time: string) => {
    if (isConfirmed) {
      setError("Anda tidak dapat mengubah waktu setelah konfirmasi booking");
      return;
    }
    
    if (!slots.find(s => s.time === time)?.available) return;
    
    setSelectedSlot(time);
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`http://localhost:8080/courts?date=${date}&time=${time}`);
      if (!res.ok) throw new Error("Failed to fetch courts");
      const data = await res.json();
      setCourts(data);
      setStep(3);
    } catch (err) {
      setError("Gagal memuat lapangan tersedia.");
      console.error(err);
    }
    setLoading(false);
  };

  const handleCourtSelect = (courtId: number) => {
    if (isConfirmed) {
      setError("Anda tidak dapat mengubah alat/lapangan setelah konfirmasi booking");
      return;
    }
    setSelectedCourt(courtId);
  };

  const handleContinuePayment = () => {
    setError("");
    setNameError("");
    setEmailError("");

    if (!customerName.trim()) {
      setNameError("Nama tidak boleh kosong");
      return;
    }

    if (!validateName(customerName)) {
      return;
    }

    if (!customerEmail.trim()) {
      setEmailError("Email tidak boleh kosong");
      return;
    }

    if (!validateEmail(customerEmail)) {
      return;
    }

    setShowModal(true);
  };

  const handleBooking = async () => {
    setLoading(true);
    setError("");
    const payload = {
      court_id: selectedCourt,
      date: date,
      start_time: selectedSlot,
      end_time: generateEndTime(selectedSlot),
      name: customerName,
      email: customerEmail,
    };

    try {
      const res = await fetch("http://localhost:8080/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      
      if (!res.ok) throw new Error("Booking failed");
      
      const result = await res.json();
      setBookingId(result.booking_id);
      setAmount(result.amount);
      setShowModal(false);
      setIsConfirmed(true); 
      
    } catch (err) {
      setError("Booking gagal. Silakan coba lagi.");
      console.error(err);
      setShowModal(false);
    }
    setLoading(false);
  };

  const generateEndTime = (startTime: string) => {
    const hour = parseInt(startTime.split(':')[0]);
    const endHour = hour + 1;
    return `${endHour.toString().padStart(2, '0')}:00`;
  };

  const handlePaymentSuccess = () => {
    setBookingSuccess(true);
    setTimeout(() => {
      window.location.reload();
    }, 2000);
  };

  const handlePaymentError = (errorMsg: string) => {
    setError(errorMsg);
    setBookingId(null);
    setIsConfirmed(false);
  };

  const handlePaymentPending = () => {
    alert("Pembayaran Anda sedang diproses. Mohon tunggu konfirmasi.");
    window.location.reload();
  };

  const resetBooking = () => {
    setStep(1);
    setDate("");
    setSlots([]);
    setSelectedSlot("");
    setCourts([]);
    setSelectedCourt(null);
    setCustomerName("");
    setCustomerEmail("");
    setBookingSuccess(false);
    setError("");
    setIsConfirmed(false);
    setNameError("");
    setEmailError("");
  };

  if (bookingSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-2xl p-8 max-w-md w-full text-center animate-fadeIn">
          <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-10 h-10 text-green-600" />
          </div>
          <h2 className="text-3xl font-bold text-gray-800 mb-2">Pembayaran Berhasil!</h2>
          <p className="text-gray-600 mb-6">
            Reservasi Pilates Anda telah dikonfirmasi. 
            Terima kasih telah melakukan pembayaran!
          </p>
          <button
            onClick={() => window.location.href = '/'}
            className="bg-gradient-to-r from-purple-600 to-pink-600 text-white px-8 py-3 rounded-xl font-semibold hover:shadow-lg transition-all"
          >
            Buat Reservasi Baru
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-pink-50 to-blue-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <div className="inline-block bg-white rounded-full p-4 shadow-lg mb-4">
            <span className="text-5xl">🧘‍♀️</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent mb-2">
            Reservasi Pilates
          </h1>
          <p className="text-gray-600">Temukan waktu sempurna untuk latihan Anda</p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border-l-4 border-red-500 rounded-lg p-4 flex items-start gap-3">
            <X className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <p className="text-red-700">{error}</p>
          </div>
        )}

        {isConfirmed && !bookingId && (
          <div className="mb-6 bg-blue-50 border-l-4 border-blue-500 rounded-lg p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
            <p className="text-blue-700">
              Booking telah dikonfirmasi. Data tidak dapat diubah. Silakan lanjutkan ke pembayaran.
            </p>
          </div>
        )}

        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-purple-600 to-pink-600 p-6">
            <div className="flex justify-between items-center max-w-2xl mx-auto">
              {[1, 2, 3].map((s) => (
                <div key={s} className="flex items-center">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold transition-all ${
                    step >= s ? "bg-white text-purple-600 scale-110" : "bg-purple-400 text-white"
                  }`}>
                    {s}
                  </div>
                  {s < 3 && (
                    <div className={`w-16 md:w-24 h-1 mx-2 transition-all ${
                      step > s ? "bg-white" : "bg-purple-400"
                    }`} />
                  )}
                </div>
              ))}
            </div>
            <div className="flex justify-between text-white text-xs md:text-sm mt-3 max-w-2xl mx-auto px-2">
              <span>Tanggal</span>
              <span>Waktu</span>
              <span>Alat</span>
            </div>
          </div>

          <div className="p-6 md:p-8">
            <div className="mb-8">
              <label className="flex items-center gap-2 text-lg font-semibold text-gray-800 mb-3">
                <Calendar className="w-5 h-5 text-purple-600" />
                1. Pilih Tanggal Latihan
                {isConfirmed && <span className="text-xs text-gray-500">(Terkunci)</span>}
              </label>
              <input
                type="date"
                value={date}
                onChange={handleDateChange}
                disabled={isConfirmed}
                min={new Date().toISOString().split('T')[0]}
                className={`w-full p-4 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:ring-2 focus:ring-purple-200 outline-none transition-all text-lg text-black font-medium ${
                  isConfirmed ? 'bg-gray-100 cursor-not-allowed' : ''
                }`}
              />
            </div>

            {step >= 2 && (
              <div className="mb-8 animate-slideIn">
                <label className="flex items-center gap-2 text-lg font-semibold text-gray-800 mb-3">
                  <Clock className="w-5 h-5 text-purple-600" />
                  2. Pilih Jam (Slot Tersedia)
                  {isConfirmed && <span className="text-xs text-gray-500">(Terkunci)</span>}
                </label>
                {loading && slots.length === 0 ? (
                  <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                    {[...Array(9)].map((_, i) => (
                      <div key={i} className="h-12 bg-gray-200 rounded-lg animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                    {slots.map((slot, idx) => (
                      <button
                        key={idx}
                        disabled={!slot.available || isConfirmed}
                        onClick={() => handleSlotClick(slot.time)}
                        className={`p-3 rounded-xl text-sm font-semibold transition-all transform hover:scale-105 ${
                          !slot.available || isConfirmed
                            ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                            : selectedSlot === slot.time
                            ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg scale-105"
                            : "bg-white border-2 border-gray-200 text-gray-700 hover:border-purple-500 hover:shadow-md"
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {step >= 3 && (
              <div className="mb-8 animate-slideIn">
                <label className="flex items-center gap-2 text-lg font-semibold text-gray-800 mb-3">
                  <MapPin className="w-5 h-5 text-purple-600" />
                  3. Pilih Alat / Lapangan
                  {isConfirmed && <span className="text-xs text-gray-500">(Terkunci)</span>}
                </label>
                {loading && courts.length === 0 ? (
                  <div className="space-y-3">
                    {[...Array(3)].map((_, i) => (
                      <div key={i} className="h-16 bg-gray-200 rounded-xl animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {courts.map((court) => (
                      <div
                        key={court.id}
                        onClick={() => handleCourtSelect(court.id)}
                        className={`p-4 border-2 rounded-xl transition-all transform hover:scale-102 ${
                          isConfirmed 
                            ? 'cursor-not-allowed opacity-60' 
                            : 'cursor-pointer'
                        } ${
                          selectedCourt === court.id
                            ? "border-purple-600 bg-purple-50 shadow-lg"
                            : "border-gray-200 hover:border-purple-300 hover:shadow-md"
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-gray-800">{court.name}</span>
                          {selectedCourt === court.id && (
                            <div className="w-6 h-6 bg-purple-600 rounded-full flex items-center justify-center">
                              <Check className="w-4 h-4 text-white" />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {selectedCourt && (
              <div className="mb-8 animate-slideIn space-y-4">
                <div>
                  <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-2">
                    <User className="w-4 h-4 text-purple-600" />
                    Nama Lengkap (minimal 5 huruf, hanya huruf)
                    {isConfirmed && <span className="text-xs text-gray-500">(Terkunci)</span>}
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={handleNameChange}
                    disabled={isConfirmed}
                    placeholder="Masukkan nama Anda (min. 5 huruf)"
                    className={`w-full p-3 border-2 rounded-xl focus:border-purple-500 focus:ring-2 focus:ring-purple-200 outline-none transition-all text-black font-medium placeholder:text-gray-400 ${
                      nameError ? 'border-red-500' : 'border-gray-200'
                    } ${isConfirmed ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                  />
                  {nameError && (
                    <div className="flex items-start gap-2 mt-2 text-red-600 text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <p>{nameError}</p>
                    </div>
                  )}
                </div>
                <div>
                  <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-2">
                    <Mail className="w-4 h-4 text-purple-600" />
                    Email (harus @gmail.com)
                    {isConfirmed && <span className="text-xs text-gray-500">(Terkunci)</span>}
                  </label>
                  <input
                    type="email"
                    value={customerEmail}
                    onChange={handleEmailChange}
                    disabled={isConfirmed}
                    placeholder="email@gmail.com"
                    className={`w-full p-3 border-2 rounded-xl focus:border-purple-500 focus:ring-2 focus:ring-purple-200 outline-none transition-all text-black font-medium placeholder:text-gray-400 ${
                      emailError ? 'border-red-500' : 'border-gray-200'
                    } ${isConfirmed ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                  />
                  {emailError && (
                    <div className="flex items-start gap-2 mt-2 text-red-600 text-sm">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <p>{emailError}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {selectedCourt && !bookingId && !isConfirmed && (
              <button
                onClick={handleContinuePayment}
                disabled={loading || !customerName || !customerEmail || !!nameError || !!emailError}
                className="w-full bg-gradient-to-r from-purple-600 to-pink-600 text-white py-4 rounded-xl font-bold text-lg hover:shadow-2xl transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Memproses...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5" />
                    Lanjut ke Konfirmasi
                  </>
                )}
              </button>
            )}

            {bookingId && !bookingSuccess && (
              <div className="animate-slideIn">
                <div className="bg-purple-50 border-2 border-purple-200 rounded-xl p-4 mb-4">
                  <p className="text-sm text-purple-800 font-semibold">
                    ✅ Booking berhasil dibuat! ID: #{bookingId}
                  </p>
                  <p className="text-xs text-purple-600 mt-1">
                    Silakan lanjutkan pembayaran untuk konfirmasi reservasi Anda
                  </p>
                  <p className="text-xs text-orange-600 mt-1 font-semibold">
                    ⚠️ Data booking tidak dapat diubah setelah konfirmasi
                  </p>
                </div>
                <Payment
                  bookingId={bookingId}
                  amount={amount}
                  customerName={customerName}
                  customerEmail={customerEmail}
                  onSuccess={handlePaymentSuccess}
                  onError={handlePaymentError}
                  onPending={handlePaymentPending}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-slideIn">
            <h3 className="text-2xl font-bold text-gray-800 mb-4">Konfirmasi Booking</h3>
            <div className="bg-yellow-50 border-l-4 border-yellow-500 p-3 mb-4">
              <p className="text-sm text-yellow-800 font-semibold">
                ⚠️ Perhatian: Setelah konfirmasi, data tidak dapat diubah!
              </p>
            </div>
            <div className="space-y-3 mb-6 text-gray-700">
              <div className="flex justify-between border-b pb-2">
                <span className="font-semibold">Tanggal:</span>
                <span>{date}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="font-semibold">Waktu:</span>
                <span>{selectedSlot} - {generateEndTime(selectedSlot)}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="font-semibold">Alat:</span>
                <span>{courts.find(c => c.id === selectedCourt)?.name}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="font-semibold">Nama:</span>
                <span>{customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold">Email:</span>
                <span className="text-sm">{customerEmail}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 border-2 border-gray-300 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-50 transition-all"
              >
                Batal
              </button>
              <button
                onClick={handleBooking}
                disabled={loading}
                className="flex-1 bg-gradient-to-r from-purple-600 to-pink-600 text-white py-3 rounded-xl font-semibold hover:shadow-lg transition-all disabled:opacity-50"
              >
                {loading ? "Memproses..." : "Konfirmasi & Lanjut"}
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }
        .animate-slideIn {
          animation: slideIn 0.4s ease-out;
        }
      `}</style>
    </div>
  );
}
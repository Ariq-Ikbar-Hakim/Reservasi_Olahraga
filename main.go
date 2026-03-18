package main

import (
	"fmt"
	"log"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/midtrans/midtrans-go"
	"github.com/midtrans/midtrans-go/snap"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

const DSN = "root:@tcp(127.0.0.1:3306)/pilates_db?charset=utf8mb4&parseTime=True&loc=Local"
const MIDTRANS_SERVER_KEY = "MIDTRANS_SERVER_KEY"
const MIDTRANS_ENV = midtrans.Sandbox

var db *gorm.DB
var snapClient snap.Client

type Court struct {
	ID   uint   `json:"id" gorm:"primaryKey"`
	Name string `json:"name"`
}

type Booking struct {
	ID            uint      `json:"id" gorm:"primaryKey"`
	CourtID       int       `json:"court_id"`
	BookingDate   string    `json:"booking_date"`
	StartTime     string    `json:"start_time"`
	EndTime       string    `json:"end_time"`
	CustomerName  string    `json:"customer_name"`
	CustomerEmail string    `json:"customer_email"`
	PaymentStatus string    `json:"payment_status"`
	PaymentID     string    `json:"payment_id"`
	Amount        int       `json:"amount"`
	CreatedAt     time.Time `json:"created_at"`
}

type BookingRequest struct {
	CourtID   int    `json:"court_id" binding:"required"`
	Date      string `json:"date" binding:"required"`
	StartTime string `json:"start_time" binding:"required"`
	EndTime   string `json:"end_time" binding:"required"`
	Name      string `json:"name" binding:"required"`
	Email     string `json:"email" binding:"required"`
}

type PaymentRequest struct {
	BookingID     int    `json:"booking_id" binding:"required"`
	Amount        int    `json:"amount" binding:"required"`
	CustomerName  string `json:"customer_name" binding:"required"`
	CustomerEmail string `json:"customer_email" binding:"required"`
}

type PaymentUpdateRequest struct {
	BookingID     int    `json:"booking_id" binding:"required"`
	PaymentStatus string `json:"payment_status" binding:"required"`
	PaymentID     string `json:"payment_id"`
	PaymentResult string `json:"payment_result"`
}

type Slot struct {
	Time      string `json:"time"`
	Available bool   `json:"available"`
}

func connectDatabase() {
	var err error
	db, err = gorm.Open(mysql.Open(DSN), &gorm.Config{})
	if err != nil {
		log.Fatal("MIDTRANS_SERVER_KEY belum di set di environment", err)
	}

	db.AutoMigrate(&Court{}, &Booking{})

	var count int64
	db.Model(&Court{}).Count(&count)
	if count == 0 {
		courts := []Court{
			{Name: "Reformer A"},
			{Name: "Reformer B"},
			{Name: "Cadillac Room"},
		}
		db.Create(&courts)
	}
}

func initMidtrans() {
	snapClient = snap.Client{}
	snapClient.New(MIDTRANS_SERVER_KEY, MIDTRANS_ENV)
}

func generateEndTime(startTime string) string {
	var hour int
	fmt.Sscanf(startTime, "%d:", &hour)
	endHour := hour + 1
	return fmt.Sprintf("%02d:00", endHour)
}

func main() {
	connectDatabase()
	initMidtrans()

	r := gin.Default()

	r.Use(func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	})

	r.GET("/slots", func(c *gin.Context) {
		date := c.Query("date")
		operationalHours := []string{"08:00 - 09:00", "09:00 - 10:00", "10:00 - 11:00", "11:00 - 12:00", "12:00 - 13:00", "13:00 - 14:00", "14:00 - 15:00", "15:00 - 16:00", "16:00 - 17:00"}
		var responseSlots []Slot

		for _, hour := range operationalHours {
			var count int64
			db.Model(&Booking{}).Where("booking_date = ? AND start_time = ?", date, hour).Count(&count)
			responseSlots = append(responseSlots, Slot{
				Time:      hour,
				Available: count < 3,
			})
		}
		c.JSON(http.StatusOK, gin.H{"date": date, "slots": responseSlots})
	})

	r.GET("/courts", func(c *gin.Context) {
		date := c.Query("date")
		time := c.Query("time")

		var allCourts []Court
		db.Find(&allCourts)

		var availableCourts []Court
		for _, court := range allCourts {
			var count int64
			db.Model(&Booking{}).Where("court_id = ? AND booking_date = ? AND start_time = ?", court.ID, date, time).Count(&count)
			if count == 0 {
				availableCourts = append(availableCourts, court)
			}
		}
		c.JSON(http.StatusOK, availableCourts)
	})

	r.POST("/book", func(c *gin.Context) {
		var req BookingRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		endTime := generateEndTime(req.StartTime)
		amount := 150000

		newBooking := Booking{
			CourtID:       req.CourtID,
			BookingDate:   req.Date,
			StartTime:     req.StartTime,
			EndTime:       endTime,
			CustomerName:  req.Name,
			CustomerEmail: req.Email,
			PaymentStatus: "PENDING",
			Amount:        amount,
		}

		if result := db.Create(&newBooking); result.Error != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "DB Error"})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"message":    "Booking Created",
			"booking_id": newBooking.ID,
			"amount":     amount,
		})
	})

	r.POST("/payment/create", func(c *gin.Context) {
		var req PaymentRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		orderID := fmt.Sprintf("PILATES-%d-%d", req.BookingID, time.Now().Unix())

		snapReq := &snap.Request{
			TransactionDetails: midtrans.TransactionDetails{
				OrderID:  orderID,
				GrossAmt: int64(req.Amount),
			},
			CustomerDetail: &midtrans.CustomerDetails{
				FName: req.CustomerName,
				Email: req.CustomerEmail,
			},
			Items: &[]midtrans.ItemDetails{
				{
					ID:    fmt.Sprintf("BOOKING-%d", req.BookingID),
					Name:  "Pilates Session",
					Price: int64(req.Amount),
					Qty:   1,
				},
			},
		}

		snapResp, err := snapClient.CreateTransaction(snapReq)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
			return
		}

		c.JSON(http.StatusOK, gin.H{
			"snap_token":   snapResp.Token,
			"redirect_url": snapResp.RedirectURL,
		})
	})

	r.POST("/payment/update", func(c *gin.Context) {
		var req PaymentUpdateRequest
		if err := c.ShouldBindJSON(&req); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		result := db.Model(&Booking{}).
			Where("id = ?", req.BookingID).
			Updates(map[string]interface{}{
				"payment_status": req.PaymentStatus,
				"payment_id":     req.PaymentID,
			})

		if result.Error != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update payment status"})
			return
		}

		c.JSON(http.StatusOK, gin.H{"message": "Payment status updated"})
	})

	r.POST("/payment/notification", func(c *gin.Context) {
		var notif map[string]interface{}
		if err := c.ShouldBindJSON(&notif); err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
			return
		}

		orderID := notif["order_id"].(string)
		transactionStatus := notif["transaction_status"].(string)
		fraudStatus := notif["fraud_status"].(string)

		var paymentStatus string
		if transactionStatus == "capture" {
			if fraudStatus == "challenge" {
				paymentStatus = "PENDING"
			} else if fraudStatus == "accept" {
				paymentStatus = "PAID"
			}
		} else if transactionStatus == "settlement" {
			paymentStatus = "PAID"
		} else if transactionStatus == "deny" || transactionStatus == "cancel" || transactionStatus == "expire" {
			paymentStatus = "FAILED"
		} else if transactionStatus == "pending" {
			paymentStatus = "PENDING"
		}

		var bookingID int
		fmt.Sscanf(orderID, "PILATES-%d", &bookingID)

		db.Model(&Booking{}).
			Where("id = ?", bookingID).
			Updates(map[string]interface{}{
				"payment_status": paymentStatus,
				"payment_id":     orderID,
			})

		c.JSON(http.StatusOK, gin.H{"message": "Notification received"})
	})

	fmt.Println("Server listening on :8080")
	r.Run(":8080")
}

import { describe, it, expect } from 'vitest';
import { parseReceiptText } from '../services/ocr';

const BILL_CORPUS = [
  // ── 1-14: Restaurants, Cafes, Food Delivery ──
  {
    name: '1. Zomato Food Delivery',
    expected: { merchant: /zomato/i, amount: 642, date: '2026-08-14', category: 'food', minItems: 2, currency: 'INR' },
    text: `TAX INVOICE
Zomato Hyperpure Kitchen
Order ID: ZOM-884210
Date: 14/08/2026
1 x Butter Chicken Bowl   320.00
2 x Garlic Naan           160.00
1 x Mango Lassi           110.00
Item Total: 590.00
Delivery Fee: 35.00
Platform Fee: 6.00
CGST 2.5%: 14.75
SGST 2.5%: 14.75
Coupon Discount: -18.50
Grand Total: ₹642.00
Paid via UPI`,
  },
  {
    name: '2. Swiggy Restaurant Order',
    expected: { merchant: /swiggy/i, amount: 495.5, date: '2026-07-22', category: 'food', minItems: 2, currency: 'INR' },
    text: `Swiggy Food Delivery
Bill No: SWG-99214
Date: 22-07-2026
2 x Masala Dosa   240.00
1 x Filter Coffee  65.00
1 x Medu Vada     140.00
Subtotal: 445.00
Packaging Charge: 25.00
Delivery Charge: 29.00
GST 5%: 22.25
Discount: -25.75
To Pay: Rs. 495.50`,
  },
  {
    name: '3. Fine Dining Restaurant w/ Service Charge',
    expected: { merchant: /toit/i, amount: 3480, date: '2026-09-02', category: 'food', minItems: 3, currency: 'INR' },
    text: `TOIT BREWPUB BENGALURU
GSTIN: 29AABCT1234E1Z5
Table: T-14   Bill No: 4421
Date: 02 Sep 2026
Truffle Fries   2   390.00   780.00
Wood Fired Pizza   1   750.00   750.00
Craft Pitcher   2   725.00   1450.00
Sub Total: 2,980.00
Service Charge 10%: 298.00
CGST: 101.00
SGST: 101.00
Grand Total: ₹3,480.00`,
  },
  {
    name: '4. Haldiram Thermal Bill',
    expected: { merchant: /haldiram/i, amount: 410, date: '2026-06-11', category: 'food', minItems: 3, currency: 'INR' },
    text: `HALDIRAM'S FOODS PVT LTD
Cash Memo #H-7712
11/06/2026 19:22
1. Raj Kachori          145.00
2. Chole Bhature        310.00
3. Sweet Lassi           95.00
Wait wait - adjust check:
Subtotal                390.00
CGST 2.5%                 9.75
SGST 2.5%                 9.75
Round Off                +0.50
Net Payable             410.00`,
  },
  {
    name: '5. Blue Tokai Coffee Roasters',
    expected: { merchant: /blue tokai/i, amount: 525, date: '2026-10-05', category: 'food', minItems: 2, currency: 'INR' },
    text: `Blue Tokai Coffee Roasters
Receipt No: BT-2044
05 Oct 2026
Iced Pour Over ......... ₹240.00
Almond Croissant ....... ₹260.00
Subtotal: ₹500.00
GST 5%: ₹25.00
Total Amount: ₹525.00
Paid by Credit Card`,
  },
  {
    name: '6. Starbucks US Receipt ($)',
    expected: { merchant: /starbucks/i, amount: 14.85, date: '2026-05-18', category: 'food', minItems: 2, currency: 'USD' },
    text: `STARBUCKS COFFEE #4912
May 18, 2026
1 Grande Oat Latte     $5.95
1 Bacon Gouda Sandwich $6.45
Subtotal               $12.40
Sales Tax              $1.05
Tip                    $1.40
Total                  $14.85
Visa **** 4821`,
  },
  {
    name: '7. Domino\'s Pizza Delivery',
    expected: { merchant: /domino/i, amount: 899, date: '2026-04-19', category: 'food', minItems: 2, currency: 'INR' },
    text: `DOMINO'S PIZZA INDIA
Order #DOM-5541
19/04/2026
Farmhouse Medium x1    459.00
Garlic Breadsticks x2  298.00
Choco Lava Cake x1     109.00
Item Total             866.00
GST 5%                  43.30
Promo Discount         -10.30
Grand Total            899.00`,
  },
  {
    name: '8. McDonald\'s Self-Order Kiosk',
    expected: { merchant: /mcdonald/i, amount: 368, date: '2026-03-08', category: 'food', minItems: 2, currency: 'INR' },
    text: `MCDONALD'S WESTLIFE
Order 108  08-03-2026
2 * McAloo Tikki Meal   280.00
1 * McFlurry Oreo        70.00
Sub-Total               350.00
CGST                     9.00
SGST                     9.00
Bill Total             ₹368.00`,
  },
  {
    name: '9. KFC Counter Receipt',
    expected: { merchant: /kfc/i, amount: 699, date: '2026-02-28', category: 'food', minItems: 2, currency: 'INR' },
    text: `KFC RESTAURANT
28/02/2026
1 x Hot & Crispy 4pc   419.00
2 x Zinger Burger      246.00
Taxable Value          665.00
GST 5%                  33.25
Round Off               +0.75
Total Payable          Rs 699.00`,
  },
  {
    name: '10. Chaayos Tea Cafe',
    expected: { merchant: /chaayos/i, amount: 315, date: '2026-01-12', category: 'food', minItems: 2, currency: 'INR' },
    text: `Chaayos Meri Wali Chai
Date: 12.01.2026
Kulhad Chai x2         200.00
Bun Maska x1           100.00
Subtotal               300.00
GST                     15.00
Net Payable            315.00`,
  },
  {
    name: '11. Barbeque Nation Group Buffet',
    expected: { merchant: /barbeque nation/i, amount: 5240, date: '2026-08-29', category: 'food', minItems: 2, currency: 'INR' },
    text: `BARBEQUE NATION HOSPITALITY
Bill No: BBQ-9910
29-08-2026
Veg Buffet   2   899.00   1798.00
Non-Veg Buffet   3   1049.00   3147.00
Subtotal: 4,945.00
CGST: 147.50
SGST: 147.50
Grand Total: ₹5,240.00`,
  },
  {
    name: '12. French Bistro Receipt (€)',
    expected: { merchant: /bistro/i, amount: 64.5, date: '2026-09-14', category: 'food', minItems: 2, currency: 'EUR' },
    text: `LE PETIT BISTRO PARIS
14/09/2026
2 x Steak Frites       44,00
1 x Creme Brulee        9,50
1 x Espresso            3,50
Subtotal               57,00
VAT 10%                 5,70
Tip                     1,80
Total EUR              €64,50`,
  },
  {
    name: '13. London Pub Receipt (£)',
    expected: { merchant: /pub|crown/i, amount: 46.8, date: '2026-07-04', category: 'food', minItems: 2, currency: 'GBP' },
    text: `The Crown & Anchor Pub
04/07/2026
2 x Fish and Chips     £32.00
2 x Pint Pale Ale      £11.00
Service Charge         £3.80
Total Due              £46.80`,
  },
  {
    name: '14. Bakery & Patisserie',
    expected: { merchant: /theobroma/i, amount: 945, date: '2026-11-01', category: 'food', minItems: 2, currency: 'INR' },
    text: `THEOBROMA FOODS PVT LTD
01 Nov 2026
1 x Dutch Truffle Cake 500g   625.00
2 x Chocolate Brownie         220.00
1 x Butter Croissant          100.00
Total Payable: ₹945.00`,
  },

  // ── 15-23: Grocery & Quick Commerce ──
  {
    name: '15. Blinkit 10-Min Grocery',
    expected: { merchant: /blinkit/i, amount: 487, date: '2026-09-10', category: 'food', minItems: 3, currency: 'INR' },
    text: `BLINKIT COMMERCE
Order ID: BLK-91822
10/09/2026
Amul Taaza Milk 1L x2   136.00
Hass Avocado 2pcs x1    189.00
Whole Wheat Bread x1     55.00
Greek Yogurt 400g x1     95.00
Handling Charge          4.00
Delivery Fee            16.00
Discount                -8.00
Grand Total            ₹487.00`,
  },
  {
    name: '16. Zepto Quick Commerce',
    expected: { merchant: /zepto/i, amount: 612, date: '2026-10-12', category: 'food', minItems: 3, currency: 'INR' },
    text: `ZEPTO MARKETPLACE
12/10/2026
Farm Eggs 12pc x1      132.00
Cold Brew Pack x2      320.00
Banana Robusta 1kg x1   68.00
Tender Coconut x2      110.00
Discount               -18.00
Total Amount           ₹612.00`,
  },
  {
    name: '17. DMart Supermarket Long Bill',
    expected: { merchant: /dmart/i, amount: 2345.5, date: '2026-06-21', category: 'food', minItems: 4, currency: 'INR' },
    text: `AVENUE SUPERMARTS LTD (DMART)
GSTIN: 27AAACA1234B1Z2
Bill No: DM-88123   21/06/2026
Fortune Sunflower Oil 5L   1   685.00   685.00
India Gate Basmati 5kg     1   590.00   590.00
Surf Excel Matic 2kg       2   380.00   760.00
Tata Tea Gold 500g         1   295.00   295.00
Subtotal                   2,330.00
GST                         15.50
Total Items: 5
Net Payable                ₹2,345.50`,
  },
  {
    name: '18. BigBasket Monthly Groceries',
    expected: { merchant: /bigbasket/i, amount: 1890, date: '2026-08-03', category: 'food', minItems: 3, currency: 'INR' },
    text: `BIGBASKET INNOVATIVE RETAIL
Order #BB-66420
2026-08-03
Organic Toor Dal 2kg   340.00
Almonds California 500g 550.00
Olive Oil Extra Virgin 1000.00
Grand Total: ₹1,890.00`,
  },
  {
    name: '19. Reliance Fresh Retail',
    expected: { merchant: /reliance fresh/i, amount: 540, date: '2026-07-15', category: 'food', minItems: 2, currency: 'INR' },
    text: `RELIANCE FRESH MART
15-07-2026
Tomatoes 2kg   80.00
Paneer 500g    220.00
Atta 5kg       240.00
Total Paid     ₹540.00`,
  },
  {
    name: '20. Whole Foods Market ($)',
    expected: { merchant: /whole foods/i, amount: 74.2, date: '2026-05-24', category: 'food', minItems: 3, currency: 'USD' },
    text: `WHOLE FOODS MARKET
05/24/2026
Organic Strawberries   $6.99
Wild Salmon Fillet     $24.50
Sourdough Loaf         $5.49
Almond Butter          $11.99
Olive Oil              $19.99
Subtotal               $68.96
Sales Tax              $5.24
Balance Due            $74.20`,
  },
  {
    name: '21. Trader Joe\'s Receipt ($)',
    expected: { merchant: /trader joe/i, amount: 42.15, date: '2026-04-11', category: 'food', minItems: 3, currency: 'USD' },
    text: `TRADER JOE'S #142
04/11/2026
Mandarin Orange Chicken $4.99
Everything Bagel Seasoning $2.49
Dark Chocolate Peanut Cups $4.49
Organic Avocados 4ct   $5.99
Cold Brew Concentrate  $8.99
Frozen Berries 2x      $12.00
Tax                    $3.20
Total                  $42.15`,
  },
  {
    name: '22. Costco Wholesale ($)',
    expected: { merchant: /costco/i, amount: 186.4, date: '2026-03-19', category: 'shopping', minItems: 2, currency: 'USD' },
    text: `COSTCO WHOLESALE #041
03/19/2026
Kirkland Paper Towels   $22.99
Air Fryer Oven          $119.99
Sparkling Water 35pk    $14.99
Rotisserie Chicken      $4.99
Subtotal                $162.96
Tax                     $23.44
Total                   $186.40`,
  },
  {
    name: '23. Swiggy Instamart',
    expected: { merchant: /instamart/i, amount: 358, date: '2026-10-20', category: 'food', minItems: 2, currency: 'INR' },
    text: `SWIGGY INSTAMART
20/10/2026
1 x Cold Coffee Can   90.00
2 x Protein Bar      180.00
1 x Ice Cream Tub     88.00
Total Payable        ₹358.00`,
  },

  // ── 24-34: Transport, Fuel, Tolls, Metro, Rail, Travel ──
  {
    name: '24. Uber Trip Receipt',
    expected: { merchant: /uber/i, amount: 428.5, date: '2026-09-16', category: 'transport', minItems: 2, currency: 'INR' },
    text: `Uber India Systems Pvt Ltd
Trip Receipt   16/09/2026
Trip Fare                310.00
Toll & Airport Surcharge 95.00
Booking Fee              23.50
Total Fare              ₹428.50
Paid via GPay`,
  },
  {
    name: '25. Ola Cabs Invoice',
    expected: { merchant: /ola/i, amount: 265, date: '2026-08-25', category: 'transport', minItems: 2, currency: 'INR' },
    text: `OLA CABS TAX INVOICE
Inv #OLA-22419
25-08-2026
Base Ride Fare         195.00
Distance & Wait Time    55.00
GST 5%                  15.00
Net Payable            ₹265.00`,
  },
  {
    name: '26. Rapido Auto/Bike',
    expected: { merchant: /rapido/i, amount: 89, date: '2026-11-02', category: 'transport', minItems: 1, currency: 'INR' },
    text: `Rapido Bike Taxi
02/11/2026
Ride Fare              ₹89.00
Total Paid             ₹89.00`,
  },
  {
    name: '27. IndianOil Petrol Pump Receipt',
    expected: { merchant: /indianoil/i, amount: 2000, date: '2026-07-30', category: 'transport', minItems: 1, currency: 'INR' },
    text: `INDIANOIL CORPORATION LTD
30/07/2026
Petrol 20.68 L @ 96.71   2,000.00
Total Amount             ₹2,000.00
Paid via UPI`,
  },
  {
    name: '28. HPCL Diesel Fuel Slip',
    expected: { merchant: /hpcl|hindustan/i, amount: 3250, date: '2026-06-15', category: 'transport', minItems: 1, currency: 'INR' },
    text: `HPCL HIGHWAY FUEL STATION
Bill No: HP-9821
15/06/2026
Diesel 36.11 L @ 90.00   3,250.00
Grand Total              Rs. 3,250.00`,
  },
  {
    name: '29. Shell Petrol Station',
    expected: { merchant: /shell/i, amount: 1500, date: '2026-09-07', category: 'transport', minItems: 1, currency: 'INR' },
    text: `Shell Fuel Station
07/09/2026
V-Power Petrol 13.88 L @ 108.07   1500.00
Total Paid                        ₹1,500.00`,
  },
  {
    name: '30. Highway Toll / FASTag Receipt',
    expected: { merchant: /toll/i, amount: 145, date: '2026-10-08', category: 'transport', minItems: 1, currency: 'INR' },
    text: `NHAI TOLL PLAZA EXPRESSWAY
08/10/2026
FASTag Single Journey   145.00
Total Paid              ₹145.00`,
  },
  {
    name: '31. Airport Parking Slip',
    expected: { merchant: /parking/i, amount: 220, date: '2026-05-03', category: 'transport', minItems: 1, currency: 'INR' },
    text: `TERMINAL PARKING MANAGEMENT
03/05/2026
4 Hours Car Parking    220.00
Grand Total            ₹220.00`,
  },
  {
    name: '32. IRCTC Train E-Ticket',
    expected: { merchant: /irctc/i, amount: 1845.4, date: '2026-08-19', category: 'transport', minItems: 2, currency: 'INR' },
    text: `IRCTC E-TICKETING SERVICE
PNR: 4528192011   19/08/2026
Vande Bharat Chair Car x1   1,780.00
IRCTC Convenience Fee          35.40
Travel Insurance               30.00
Total Fare                  ₹1,845.40`,
  },
  {
    name: '33. IndiGo Flight Booking',
    expected: { merchant: /indigo/i, amount: 6420, date: '2026-11-12', category: 'travel', minItems: 2, currency: 'INR' },
    text: `INDIGO AIRLINES (INTERGLOBE)
Booking ID: 6E-9102A
12 Nov 2026
BLR to GOI Flight Fare    5,420.00
Airport & Seat Fees       1,000.00
Total Payable            ₹6,420.00`,
  },
  {
    name: '34. Airbnb Stay Invoice',
    expected: { merchant: /airbnb/i, amount: 18600, date: '2026-12-01', category: 'travel', minItems: 2, currency: 'INR' },
    text: `Airbnb Payments India
Receipt #AB-77412   01/12/2026
Villa Stay (3 nights)   15,000.00
Cleaning Fee             1,500.00
Service Fee              1,350.00
GST                        750.00
Total Paid              ₹18,600.00`,
  },

  // ── 35-41: Utilities, Telecom, Internet, Rent ──
  {
    name: '35. Tata Power Electricity Bill',
    expected: { merchant: /tata power/i, amount: 2840, date: '2026-09-05', category: 'bills', minItems: 2, currency: 'INR' },
    text: `TATA POWER COMPANY LTD
Bill No: TP-440192   05/09/2026
Energy Charges 310 kWh   2,420.00
Fixed Demand Charge        280.00
Electricity Duty           140.00
Net Payable              ₹2,840.00`,
  },
  {
    name: '36. BESCOM Electricity Bill',
    expected: { merchant: /bescom/i, amount: 1620, date: '2026-08-05', category: 'bills', minItems: 2, currency: 'INR' },
    text: `BESCOM ELECTRICITY BILL
05-08-2026
Units Consumed Charges   1,440.00
Fixed Meter Charges        180.00
Total Amount Due         ₹1,620.00`,
  },
  {
    name: '37. Airtel Fiber Broadband',
    expected: { merchant: /airtel/i, amount: 1178.82, date: '2026-10-01', category: 'bills', minItems: 1, currency: 'INR' },
    text: `BHARTI AIRTEL LIMITED
Invoice No: AIR-90211
01 Oct 2026
Airtel Fiber 300Mbps Plan   999.00
CGST 9%                      89.91
SGST 9%                      89.91
Total Payable             ₹1,178.82`,
  },
  {
    name: '38. Jio Postpaid Mobile Bill',
    expected: { merchant: /jio/i, amount: 706.82, date: '2026-07-02', category: 'bills', minItems: 1, currency: 'INR' },
    text: `RELIANCE JIO INFOCOMM
02/07/2026
Jio Postpaid Family Plan   599.00
IGST 18%                   107.82
Amount Payable            ₹706.82`,
  },
  {
    name: '39. Mahanagar Piped Gas Bill',
    expected: { merchant: /mahanagar gas/i, amount: 920, date: '2026-06-09', category: 'bills', minItems: 1, currency: 'INR' },
    text: `MAHANAGAR GAS LIMITED
09/06/2026
PNG Gas Consumption      876.00
VAT & Charges             44.00
Bill Total               ₹920.00`,
  },
  {
    name: '40. Apartment Rent & Maintenance Receipt',
    expected: { merchant: /emerald|property|housing/i, amount: 34500, date: '2026-11-05', category: 'rent', minItems: 2, currency: 'INR' },
    text: `EMERALD APARTMENT HOUSING
Receipt #RNT-1102   05/11/2026
Monthly Rent Flat 4B     32,000.00
Maintenance Charges       2,500.00
Total Paid              ₹34,500.00`,
  },
  {
    name: '41. Water Utility Bill',
    expected: { merchant: /bwssb|water/i, amount: 480, date: '2026-05-14', category: 'bills', minItems: 1, currency: 'INR' },
    text: `BWSSB WATER SUPPLY BOARD
14/05/2026
Water Supply Charges     480.00
Total Due                ₹480.00`,
  },

  // ── 42-46: Health, Pharmacy, Clinics ──
  {
    name: '42. Apollo Pharmacy Medicine Bill',
    expected: { merchant: /apollo pharmacy/i, amount: 648, date: '2026-09-21', category: 'health', minItems: 3, currency: 'INR' },
    text: `APOLLO PHARMACY LTD
Bill No: AP-33219   21/09/2026
Dolo 650mg Strip x2       66.00
Augmentin 625 Tab x1     282.00
Vitamin D3 Capsules x1   300.00
GST Included
Net Payable             ₹648.00`,
  },
  {
    name: '43. Tata 1mg Online Pharmacy',
    expected: { merchant: /1mg|tata 1mg/i, amount: 1120, date: '2026-08-11', category: 'health', minItems: 2, currency: 'INR' },
    text: `TATA 1MG HEALTHCARE
11/08/2026
Omron BP Monitor         980.00
Electral Powder Pack x5  115.00
Delivery Fee              25.00
Total Payable          ₹1,120.00`,
  },
  {
    name: '44. Dr Lal PathLabs Diagnostic Bill',
    expected: { merchant: /lal pathlabs/i, amount: 1950, date: '2026-10-03', category: 'health', minItems: 2, currency: 'INR' },
    text: `DR LAL PATHLABS
03/10/2026
Complete Blood Count     450.00
Lipid Profile & Thyroid 1,500.00
Total Amount           ₹1,950.00`,
  },
  {
    name: '45. Dental Clinic Invoice',
    expected: { merchant: /dental/i, amount: 2200, date: '2026-07-17', category: 'health', minItems: 2, currency: 'INR' },
    text: `BRIGHT SMILE DENTAL CLINIC
17/07/2026
Doctor Consultation      700.00
Scaling & Polishing    1,500.00
Amount Paid            ₹2,200.00`,
  },
  {
    name: '46. CVS Pharmacy ($)',
    expected: { merchant: /cvs/i, amount: 28.45, date: '2026-04-22', category: 'health', minItems: 2, currency: 'USD' },
    text: `CVS PHARMACY #8821
04/22/2026
Ibuprofen 200ct         $12.99
Bandage Variety Pack    $13.20
Sales Tax                $2.26
Total                   $28.45`,
  },

  // ── 47-53: Shopping, Retail, Electronics, Apparel ──
  {
    name: '47. Amazon.in Multi-line Wrapped Invoice',
    expected: { merchant: /amazon/i, amount: 24900, date: '2026-09-28', category: 'shopping', minItems: 1, currency: 'INR' },
    text: `TAX INVOICE
Amazon Retail India Pvt Ltd
Order #AMZ-402-99182
28/09/2026
Apple AirPods Pro (2nd Gen)
1 x ₹24,900.00   ₹24,900.00
Grand Total: ₹24,900.00`,
  },
  {
    name: '48. Flipkart Order Invoice',
    expected: { merchant: /flipkart/i, amount: 1899, date: '2026-10-14', category: 'shopping', minItems: 2, currency: 'INR' },
    text: `FLIPKART INTERNET PVT LTD
14/10/2026
Logitech Wireless Mouse   1,399.00
USB-C Braided Cable         500.00
Total Payable             ₹1,899.00`,
  },
  {
    name: '49. Myntra Fashion Order',
    expected: { merchant: /myntra/i, amount: 2749, date: '2026-08-08', category: 'shopping', minItems: 2, currency: 'INR' },
    text: `MYNTRA DESIGNS PVT LTD
08/08/2026
Linen Casual Shirt       1,799.00
Chinos Trousers          1,199.00
Convenience Fee             50.00
Coupon Discount           -299.00
Net Payable             ₹2,749.00`,
  },
  {
    name: '50. Decathlon Sports Store',
    expected: { merchant: /decathlon/i, amount: 3497, date: '2026-07-09', category: 'shopping', minItems: 2, currency: 'INR' },
    text: `DECATHLON SPORTS INDIA
09/07/2026
Running Shoes Kiprun     2,499.00
Trekking Backpack 20L      998.00
Total                    ₹3,497.00`,
  },
  {
    name: '51. IKEA Store India',
    expected: { merchant: /ikea/i, amount: 4680, date: '2026-06-25', category: 'shopping', minItems: 3, currency: 'INR' },
    text: `IKEA INDIA PVT LTD
25/06/2026
LACK Side Table          1,290.00
FEJKA Artificial Plant     490.00
TILLREDA Induction Hob   2,900.00
Grand Total             ₹4,680.00`,
  },
  {
    name: '52. Zara Retail Bill',
    expected: { merchant: /zara/i, amount: 5990, date: '2026-11-10', category: 'shopping', minItems: 2, currency: 'INR' },
    text: `ZARA FASHION INDIA
10/11/2026
Oversized Cotton Jacket  4,590.00
Ribbed Knit Sweater      1,400.00
Total Payable           ₹5,990.00`,
  },
  {
    name: '53. Croma Electronics',
    expected: { merchant: /croma/i, amount: 12990, date: '2026-09-12', category: 'shopping', minItems: 1, currency: 'INR' },
    text: `CROMA INFINITI RETAIL
12/09/2026
Sony WH-CH720N Headphones  12,990.00
Total Amount              ₹12,990.00`,
  },

  // ── 54-58: Entertainment, Subscriptions, Education ──
  {
    name: '54. BookMyShow / PVR Movie Tickets',
    expected: { merchant: /bookmyshow/i, amount: 980, date: '2026-10-18', category: 'entertainment', minItems: 2, currency: 'INR' },
    text: `BOOKMYSHOW CINEMA TICKET
18/10/2026
PVR IMAX Tickets x2      820.00
Caramel Popcorn Tub      160.00
Total Paid               ₹980.00`,
  },
  {
    name: '55. Spotify Family Plan',
    expected: { merchant: /spotify/i, amount: 179, date: '2026-11-01', category: 'entertainment', minItems: 1, currency: 'INR' },
    text: `Spotify India
01/11/2026
Spotify Premium Family   ₹179.00
Total                    ₹179.00`,
  },
  {
    name: '56. Cult.fit Annual Membership',
    expected: { merchant: /cult/i, amount: 14990, date: '2026-01-05', category: 'subscriptions', minItems: 1, currency: 'INR' },
    text: `CULT.FIT WELLNESS
05/01/2026
Cultpass Elite Annual Plan   14,990.00
Grand Total                  ₹14,990.00`,
  },
  {
    name: '57. Udemy Course Invoice ($)',
    expected: { merchant: /udemy/i, amount: 19.99, date: '2026-05-09', category: 'education', minItems: 1, currency: 'USD' },
    text: `Udemy Inc.
Invoice #UD-8812   05/09/2026
TypeScript Systems Course   $19.99
Total Paid                  $19.99`,
  },
  {
    name: '58. GitHub Team Subscription ($)',
    expected: { merchant: /github/i, amount: 48, date: '2026-09-01', category: 'subscriptions', minItems: 1, currency: 'USD' },
    text: `GitHub, Inc.
2026-09-01
GitHub Team Monthly Plan   $48.00
Total Charged              $48.00`,
  },
  {
    name: '59. Dot-Matrix Thermal Restaurant Bill (Noisy POS Tax Flags)',
    expected: { merchant: /supper|factory/i, amount: 2522, date: '2007-06-02', category: 'food', minItems: 9, currency: 'INR' },
    text: `THE SUPPER FACTORY
(A unit of Manchanda Int. Ltd.)
E-15, East Of Kailash
New Delhi 110065
TIN NO. 07200161770
Bill No :12897      Date: 02/06/2007
Table :30           Waitor:
Cashier RAM         Covers: 0
Dish                      Qty      Amnt
Lahori Murgh Tandoori F 1 %    180.00
Tsf Platter Paneer Aati 2 ¥    300.00
Papad                     5 *     75.00
Assorted Veg Platter      2 %    500.00
Tsf Platter Kadhai Pane   2 X    300.00
Choice Of Juice           4 %    160.00
Aerated Water             2 ¥     60.00
Bottled Water             3 X     36.00
Premium Whisky            4 #    100.00
Beer Bottle               5 #0   300.00
2011.00
Service Charge @10.00 : + 201.10
AT.    @12.50 : + 221.51
V.A.T. @20.00 : + 88.00
Grand Total : 2521.61
Net to Pay : 2522.00
Office Copy`,
  },
];

describe(`OCR Bill Digitalization Suite (${BILL_CORPUS.length} bill formats)`, () => {
  BILL_CORPUS.forEach((bill) => {
    it(`digitalizes ${bill.name}`, () => {
      const parsed = parseReceiptText(bill.text);

      expect(parsed.success).toBe(true);
      expect(parsed.merchant).toMatch(bill.expected.merchant);
      expect(parsed.amount).toBeCloseTo(bill.expected.amount, 2);
      expect(parsed.date).toBe(bill.expected.date);
      expect(parsed.currency).toBe(bill.expected.currency);
      expect(parsed.category).toBe(bill.expected.category);
      expect(parsed.items.length).toBeGreaterThanOrEqual(bill.expected.minItems);
      parsed.items.forEach((item) => {
        expect(item.name.length).toBeGreaterThanOrEqual(2);
        expect(item.qty).toBeGreaterThan(0);
        expect(item.totalPrice).toBeGreaterThan(0);
      });
    });
  });
});

const express = require('express');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3000;
const JWT_SECRET = 'dakt-rental-secret-2025';

// Middleware
app.use(express.json());
app.use(express.static('public'));

// Load database
const loadDatabase = () => {
    try {
        const data = fs.readFileSync(path.join(__dirname, 'data', 'database.json'), 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error('Lỗi khi đọc database:', error);
        return {
            users: [],
            vehicles: [],
            bookings: [],
            departments: [],
            settings: {},
            systemLogs: []
        };
    }
};

// Save database
const saveDatabase = (data) => {
    try {
        fs.writeFileSync(
            path.join(__dirname, 'data', 'database.json'), 
            JSON.stringify(data, null, 2)
        );
        return true;
    } catch (error) {
        console.error('Lỗi khi ghi database:', error);
        return false;
    }
};

// Authentication middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Token không tồn tại' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Token không hợp lệ' });
        }
        req.user = user;
        next();
    });
};

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'home.html'));
});

app.get('/booking', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'booking.html'));
});

app.get('/profile', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'profile.html'));
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// API Routes

// Auth routes
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const db = loadDatabase();
        
        const user = db.users.find(u => u.email === email && u.password === password);
        if (!user) {
            return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng' });
        }

        const token = jwt.sign(
            { 
                id: user.id, 
                email: user.email, 
                role: user.role 
            }, 
            JWT_SECRET, 
            { expiresIn: '24h' }
        );

        // Log activity
        db.systemLogs.push({
            id: db.systemLogs.length + 1,
            timestamp: new Date().toISOString(),
            action: 'USER_LOGIN',
            userId: user.id,
            details: `Người dùng ${user.fullName} đăng nhập`
        });
        saveDatabase(db);

        res.json({
            message: 'Đăng nhập thành công',
            user: {
                id: user.id,
                email: user.email,
                fullName: user.fullName,
                phone: user.phone,
                birthday: user.birthday,
                cccd: user.cccd,
                department: user.department,
                position: user.position,
                role: user.role
            },
            token
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

app.post('/api/auth/register', async (req, res) => {
    try {
        const { email, password, fullName, phone, birthday, cccd, department, position } = req.body;
        const db = loadDatabase();
        
        // Check if user exists
        const existingUser = db.users.find(u => u.email === email);
        if (existingUser) {
            return res.status(400).json({ error: 'Email đã tồn tại' });
        }

        const newUser = {
            id: db.users.length + 1,
            email,
            password,
            fullName,
            phone,
            birthday,
            cccd,
            department,
            position,
            role: 'user',
            createdAt: new Date().toISOString()
        };

        db.users.push(newUser);

        // Log activity
        db.systemLogs.push({
            id: db.systemLogs.length + 1,
            timestamp: new Date().toISOString(),
            action: 'USER_REGISTER',
            userId: newUser.id,
            details: `Người dùng ${newUser.fullName} đăng ký tài khoản`
        });

        saveDatabase(db);

        const token = jwt.sign(
            { 
                id: newUser.id, 
                email: newUser.email, 
                role: newUser.role 
            }, 
            JWT_SECRET, 
            { expiresIn: '24h' }
        );

        res.json({
            message: 'Đăng ký thành công',
            user: {
                id: newUser.id,
                email: newUser.email,
                fullName: newUser.fullName,
                phone: newUser.phone,
                birthday: newUser.birthday,
                cccd: newUser.cccd,
                department: newUser.department,
                position: newUser.position,
                role: newUser.role
            },
            token
        });
    } catch (error) {
        console.error('Register error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

// Vehicle routes
app.get('/api/vehicles', (req, res) => {
    try {
        const { startTime, endTime, type, capacity, fuelType, priceRange } = req.query;
        const db = loadDatabase();
        
        let vehicles = db.vehicles.filter(vehicle => vehicle.isAvailable);

        // Filter by type
        if (type && type !== 'all') {
            vehicles = vehicles.filter(vehicle => vehicle.type === type);
        }

        // Filter by capacity
        if (capacity && capacity !== 'all') {
            const cap = parseInt(capacity);
            if (cap === 7) {
                vehicles = vehicles.filter(vehicle => vehicle.capacity >= 7);
            } else {
                vehicles = vehicles.filter(vehicle => vehicle.capacity === cap);
            }
        }

        // Filter by fuel type
        if (fuelType && fuelType !== 'all') {
            vehicles = vehicles.filter(vehicle => vehicle.fuelType === fuelType);
        }

        // Filter by price range
        if (priceRange && priceRange !== 'all') {
            const [min, max] = priceRange.split('-').map(Number);
            vehicles = vehicles.filter(vehicle => 
                vehicle.pricePerHour >= min && vehicle.pricePerHour <= max
            );
        }

        // Check availability for time period
        if (startTime && endTime) {
            const start = new Date(startTime);
            const end = new Date(endTime);
            
            vehicles = vehicles.filter(vehicle => {
                const conflictingBookings = db.bookings.filter(booking => 
                    booking.vehicleId === vehicle.id && 
                    booking.status !== 'cancelled' &&
                    (
                        (new Date(booking.startTime) <= end && new Date(booking.endTime) >= start)
                    )
                );
                return conflictingBookings.length === 0;
            });
        }

        res.json(vehicles);
    } catch (error) {
        console.error('Get vehicles error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

app.get('/api/vehicles/types', (req, res) => {
    try {
        const db = loadDatabase();
        const types = [...new Set(db.vehicles.map(vehicle => vehicle.type))];
        res.json(types);
    } catch (error) {
        console.error('Get vehicle types error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

app.get('/api/vehicles/:id', (req, res) => {
    try {
        const { id } = req.params;
        const db = loadDatabase();
        const vehicle = db.vehicles.find(v => v.id === parseInt(id));
        
        if (!vehicle) {
            return res.status(404).json({ error: 'Không tìm thấy xe' });
        }
        
        res.json(vehicle);
    } catch (error) {
        console.error('Get vehicle error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

// Booking routes
app.post('/api/bookings', authenticateToken, async (req, res) => {
    try {
        const bookingData = req.body;
        const db = loadDatabase();
        
        // Calculate duration and price
        const startTime = new Date(bookingData.startTime);
        const endTime = new Date(bookingData.endTime);
        const durationMs = endTime - startTime;
        const durationHours = Math.ceil(durationMs / (1000 * 60 * 60));
        
        const vehicle = db.vehicles.find(v => v.id === bookingData.vehicleId);
        if (!vehicle) {
            return res.status(404).json({ error: 'Không tìm thấy xe' });
        }

        let totalPrice = durationHours * vehicle.pricePerHour;
        
        // Apply discounts
        if (durationHours > 72) {
            totalPrice *= 0.8; // 20% discount
        } else if (durationHours > 24) {
            totalPrice *= 0.9; // 10% discount
        }
        
        totalPrice = Math.round(totalPrice);

        const newBooking = {
            id: db.bookings.length + 1,
            userId: req.user.id,
            ...bookingData,
            durationHours,
            totalPrice,
            status: 'pending',
            managerNote: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        db.bookings.push(newBooking);

        // Log activity
        db.systemLogs.push({
            id: db.systemLogs.length + 1,
            timestamp: new Date().toISOString(),
            action: 'BOOKING_CREATED',
            userId: req.user.id,
            details: `Đơn đặt xe #${newBooking.id} được tạo bởi ${bookingData.customerName}`
        });

        saveDatabase(db);

        res.json({
            message: 'Đặt xe thành công! Vui lòng chờ xác nhận từ quản lý.',
            booking: newBooking
        });
    } catch (error) {
        console.error('Create booking error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

app.get('/api/bookings', authenticateToken, (req, res) => {
    try {
        const { status, page = 1, limit = 20 } = req.query;
        const db = loadDatabase();
        
        let bookings = db.bookings;

        // Filter by user role
        if (req.user.role !== 'manager') {
            bookings = bookings.filter(booking => booking.userId === req.user.id);
        }

        // Filter by status
        if (status && status !== 'all') {
            bookings = bookings.filter(booking => booking.status === status);
        }

        // Add vehicle info to bookings
        const bookingsWithDetails = bookings.map(booking => {
            const vehicle = db.vehicles.find(v => v.id === booking.vehicleId);
            return {
                ...booking,
                vehicleLicense: vehicle?.licensePlate,
                vehicleModel: vehicle?.model,
                vehicleType: vehicle?.type
            };
        });

        // Pagination
        const startIndex = (page - 1) * limit;
        const endIndex = startIndex + parseInt(limit);
        const paginatedBookings = bookingsWithDetails.slice(startIndex, endIndex);

        res.json({
            bookings: paginatedBookings,
            total: bookings.length,
            totalPages: Math.ceil(bookings.length / limit),
            currentPage: parseInt(page)
        });
    } catch (error) {
        console.error('Get bookings error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

app.put('/api/bookings/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        const db = loadDatabase();
        
        const bookingIndex = db.bookings.findIndex(b => b.id === parseInt(id));
        if (bookingIndex === -1) {
            return res.status(404).json({ error: 'Không tìm thấy đơn đặt' });
        }

        // Check permission
        if (req.user.role !== 'manager' && db.bookings[bookingIndex].userId !== req.user.id) {
            return res.status(403).json({ error: 'Không có quyền chỉnh sửa đơn này' });
        }

        db.bookings[bookingIndex] = {
            ...db.bookings[bookingIndex],
            ...updates,
            updatedAt: new Date().toISOString()
        };

        // Log activity
        db.systemLogs.push({
            id: db.systemLogs.length + 1,
            timestamp: new Date().toISOString(),
            action: 'BOOKING_UPDATED',
            userId: req.user.id,
            details: `Đơn đặt xe #${id} được cập nhật`
        });

        saveDatabase(db);

        res.json({
            message: 'Cập nhật đơn đặt thành công',
            booking: db.bookings[bookingIndex]
        });
    } catch (error) {
        console.error('Update booking error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

// User routes
app.get('/api/user/profile', authenticateToken, (req, res) => {
    try {
        const db = loadDatabase();
        const user = db.users.find(u => u.id === req.user.id);
        
        if (!user) {
            return res.status(404).json({ error: 'Không tìm thấy người dùng' });
        }

        // Remove password from response
        const { password, ...userWithoutPassword } = user;
        res.json(userWithoutPassword);
    } catch (error) {
        console.error('Get user profile error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

app.put('/api/user/profile', authenticateToken, async (req, res) => {
    try {
        const profileData = req.body;
        const db = loadDatabase();
        
        const userIndex = db.users.findIndex(u => u.id === req.user.id);
        if (userIndex === -1) {
            return res.status(404).json({ error: 'Không tìm thấy người dùng' });
        }

        db.users[userIndex] = {
            ...db.users[userIndex],
            ...profileData
        };

        // Log activity
        db.systemLogs.push({
            id: db.systemLogs.length + 1,
            timestamp: new Date().toISOString(),
            action: 'PROFILE_UPDATED',
            userId: req.user.id,
            details: `Người dùng cập nhật thông tin cá nhân`
        });

        saveDatabase(db);

        // Remove password from response
        const { password, ...userWithoutPassword } = db.users[userIndex];

        res.json({
            message: 'Cập nhật thông tin thành công',
            user: userWithoutPassword
        });
    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

// Department routes
app.get('/api/departments', (req, res) => {
    try {
        const db = loadDatabase();
        res.json(db.departments);
    } catch (error) {
        console.error('Get departments error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

// Stats routes
app.get('/api/stats', authenticateToken, (req, res) => {
    try {
        const db = loadDatabase();
        
        const stats = {
            totalBookings: db.bookings.length,
            pendingBookings: db.bookings.filter(b => b.status === 'pending').length,
            confirmedBookings: db.bookings.filter(b => b.status === 'confirmed').length,
            completedBookings: db.bookings.filter(b => b.status === 'completed').length,
            cancelledBookings: db.bookings.filter(b => b.status === 'cancelled').length,
            totalRevenue: db.bookings.reduce((sum, booking) => sum + booking.totalPrice, 0),
            totalUsers: db.users.length,
            availableVehicles: db.vehicles.filter(v => v.isAvailable).length,
            greenVehicles: db.vehicles.filter(v => v.fuelType === 'Điện' || v.fuelType === 'Hybrid').length,
            greenBookings: db.bookings.filter(booking => {
                const vehicle = db.vehicles.find(v => v.id === booking.vehicleId);
                return vehicle && (vehicle.fuelType === 'Điện' || vehicle.fuelType === 'Hybrid');
            }).length
        };

        res.json(stats);
    } catch (error) {
        console.error('Get stats error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

// Settings routes
app.get('/api/settings', (req, res) => {
    try {
        const db = loadDatabase();
        res.json(db.settings);
    } catch (error) {
        console.error('Get settings error:', error);
        res.status(500).json({ error: 'Lỗi server' });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server đang chạy trên port ${PORT}`);
    console.log(`📧 Tài khoản demo:`);
    console.log(`   Manager: admin@dakt.com / admin123`);
    console.log(`   User: nhanvien1@dakt.com / 123456`);
    console.log(`🌐 Truy cập: http://localhost:${PORT}`);
    
    // Check required files
    const filesToCheck = [
        'home.html',
        'booking.html', 
        'profile.html',
        'admin.html',
        'style.css',
        'script.js',
        'profile.js',
        'admin.js'
    ];
    
    console.log('\n📁 Kiểm tra file:');
    filesToCheck.forEach(file => {
        const filePath = path.join(__dirname, 'public', file);
        const exists = fs.existsSync(filePath);
        console.log(`   ${file}: ${exists ? '✅' : '❌'}`);
    });
});
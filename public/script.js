class ErrorHandler {
    static handleAPIError(error, context) {
        console.error(`API Error in ${context}:`, error);
        
        if (error.message.includes('Failed to fetch')) {
            return 'Mất kết nối với máy chủ. Vui lòng kiểm tra kết nối internet.';
        }
        
        if (error.message.includes('401')) {
            return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
        }
        
        if (error.message.includes('403')) {
            return 'Bạn không có quyền thực hiện thao tác này.';
        }
        
        if (error.message.includes('404')) {
            return 'Không tìm thấy tài nguyên.';
        }
        
        if (error.message.includes('500')) {
            return 'Lỗi máy chủ. Vui lòng thử lại sau.';
        }
        
        return error.message || 'Đã xảy ra lỗi không xác định.';
    }
}

class ApiService {
    static async request(endpoint, options = {}, retries = 3) {
        const token = localStorage.getItem('dakt_token');
        const config = {
            headers: {
                'Content-Type': 'application/json',
                ...(token && { 'Authorization': `Bearer ${token}` }),
            },
            ...options
        };

        if (options.body) {
            config.body = JSON.stringify(options.body);
        }

        for (let attempt = 1; attempt <= retries; attempt++) {
            try {
                const response = await fetch(`/api${endpoint}`, config);
                
                if (response.status === 401) {
                    // Token hết hạn, đăng xuất
                    localStorage.removeItem('dakt_token');
                    localStorage.removeItem('dakt_user');
                    window.location.href = '/';
                    throw new Error('Phiên đăng nhập đã hết hạn');
                }
                
                if (!response.ok) {
                    const errorData = await response.json().catch(() => ({ 
                        error: `HTTP ${response.status}: ${response.statusText}` 
                    }));
                    throw new Error(errorData.error || `Request failed with status ${response.status}`);
                }

                const data = await response.json();
                return data;
            } catch (error) {
                if (attempt === retries) {
                    throw error;
                }
                // Chờ 1 giây trước khi thử lại
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
    }

    static async login(email, password) {
        return this.request('/auth/login', {
            method: 'POST',
            body: { email, password }
        });
    }

    static async register(userData) {
        return this.request('/auth/register', {
            method: 'POST',
            body: userData
        });
    }

    static async getVehicles(startTime, endTime, type = 'all', capacity = 'all', fuelType = 'all', priceRange = 'all') {
        const params = new URLSearchParams();
        if (startTime) params.append('startTime', startTime);
        if (endTime) params.append('endTime', endTime);
        if (type && type !== 'all') params.append('type', type);
        if (capacity && capacity !== 'all') params.append('capacity', capacity);
        if (fuelType && fuelType !== 'all') params.append('fuelType', fuelType);
        if (priceRange && priceRange !== 'all') params.append('priceRange', priceRange);
        
        return this.request(`/vehicles?${params}`);
    }

    static async getVehicleTypes() {
        return this.request('/vehicles/types');
    }

    static async getVehicle(id) {
        return this.request(`/vehicles/${id}`);
    }

    static async createBooking(bookingData) {
        return this.request('/bookings', {
            method: 'POST',
            body: bookingData
        });
    }

    static async getBookings(status = 'all', page = 1, limit = 20) {
        const params = new URLSearchParams();
        if (status !== 'all') params.append('status', status);
        params.append('page', page);
        params.append('limit', limit);
        
        return this.request(`/bookings?${params}`);
    }

    static async getStats() {
        return this.request('/stats');
    }

    static async updateBooking(id, updates) {
        return this.request(`/bookings/${id}`, {
            method: 'PUT',
            body: updates
        });
    }

    static async getUserProfile() {
        return this.request('/user/profile');
    }

    static async updateUserProfile(profileData) {
        return this.request('/user/profile', {
            method: 'PUT',
            body: profileData
        });
    }

    static async getDepartments() {
        return this.request('/departments');
    }

    static async getSettings() {
        return this.request('/settings');
    }

    // Cache management
    static clearCache() {
        // Clear any cached data if needed
    }
}

class AuthManager {
    constructor() {
        this.currentUser = JSON.parse(localStorage.getItem('dakt_user') || 'null');
        this.token = localStorage.getItem('dakt_token');
        this.init();
    }

    init() {
        this.setupAuthModal();
        this.updateAuthUI();
        this.setupAutoLogout();
    }

    setupAuthModal() {
        const modal = document.getElementById('auth-modal');
        const loginBtn = document.getElementById('login-btn');
        const closeBtn = document.getElementById('close-modal');
        const authForm = document.getElementById('auth-form');
        const toggleAuth = document.getElementById('toggle-auth');

        if (loginBtn) {
            loginBtn.addEventListener('click', () => {
                this.showAuthModal();
            });
        }

        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                this.hideAuthModal();
            });
        }

        if (authForm) {
            authForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleAuth();
            });
        }

        if (toggleAuth) {
            toggleAuth.addEventListener('click', (e) => {
                e.preventDefault();
                this.toggleAuthMode();
            });
        }

        // Close modal when clicking outside or pressing ESC
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.hideAuthModal();
                }
            });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
                    this.hideAuthModal();
                }
            });
        }
    }

    setupAutoLogout() {
        // Auto logout after 24 hours
        setTimeout(() => {
            if (this.currentUser) {
                this.logout();
                Utils.showAlert('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'warning');
            }
        }, 24 * 60 * 60 * 1000); // 24 hours
    }

    showAuthModal() {
        const modal = document.getElementById('auth-modal');
        if (modal) {
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
            
            // Focus on first input
            const firstInput = modal.querySelector('input');
            if (firstInput) {
                setTimeout(() => firstInput.focus(), 100);
            }
        }
        this.resetAuthForm();
    }

    hideAuthModal() {
        const modal = document.getElementById('auth-modal');
        if (modal) {
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }
        this.resetAuthForm();
    }

    toggleAuthMode() {
        const title = document.getElementById('auth-title');
        const submitBtn = document.getElementById('auth-submit-text');
        const toggleLink = document.getElementById('toggle-auth');
        const extraFields = ['auth-fullname-group', 'auth-phone-group', 'auth-birthday-group', 
                            'auth-cccd-group', 'auth-department-group', 'auth-position-group'];

        if (title && title.textContent.includes('Đăng nhập')) {
            // Switch to register mode
            title.textContent = '👤 Đăng ký tài khoản';
            if (submitBtn) submitBtn.textContent = 'Đăng ký';
            if (toggleLink) toggleLink.innerHTML = 'Đã có tài khoản? <a href="#" tabindex="0">Đăng nhập</a>';
            
            extraFields.forEach(fieldId => {
                const field = document.getElementById(fieldId);
                if (field) field.classList.remove('hidden');
            });

            // Load departments for registration
            this.loadDepartments();
        } else {
            // Switch to login mode
            if (title) title.textContent = '🔐 Đăng nhập';
            if (submitBtn) submitBtn.textContent = 'Đăng nhập';
            if (toggleLink) toggleLink.innerHTML = 'Chưa có tài khoản? <a href="#" tabindex="0">Đăng ký</a>';
            
            extraFields.forEach(fieldId => {
                const field = document.getElementById(fieldId);
                if (field) field.classList.add('hidden');
            });
        }
        
        // Reset alerts
        const authAlert = document.getElementById('auth-alert');
        if (authAlert) authAlert.innerHTML = '';
    }

    async loadDepartments() {
        try {
            const departments = await ApiService.getDepartments();
            const departmentSelect = document.getElementById('auth-department');
            
            if (departmentSelect && departments.length > 0) {
                departmentSelect.innerHTML = '<option value="">Chọn phòng ban</option>';
                departments.forEach(dept => {
                    const option = document.createElement('option');
                    option.value = dept.id;
                    option.textContent = dept.name;
                    departmentSelect.appendChild(option);
                });
            }
        } catch (error) {
            console.error('Failed to load departments:', error);
        }
    }

    async handleAuth() {
        const email = document.getElementById('auth-email').value.trim();
        const password = document.getElementById('auth-password').value;
        const isLoginMode = document.getElementById('auth-title').textContent.includes('Đăng nhập');

        const submitText = document.getElementById('auth-submit-text');
        const loading = document.getElementById('auth-loading');

        // Enhanced validation
        if (!email || !password) {
            Utils.showAlert('Vui lòng điền đầy đủ thông tin', 'error', 'auth-alert');
            return;
        }

        if (!isLoginMode) {
            const fullName = document.getElementById('auth-fullname').value.trim();
            const phone = document.getElementById('auth-phone').value.trim();
            const birthday = document.getElementById('auth-birthday').value;
            const cccd = document.getElementById('auth-cccd').value.trim();
            const department = document.getElementById('auth-department').value;
            const position = document.getElementById('auth-position').value.trim();

            if (!fullName || !phone || !birthday || !cccd) {
                Utils.showAlert('Vui lòng điền đầy đủ thông tin cá nhân', 'error', 'auth-alert');
                return;
            }

            if (!Utils.validatePhone(phone)) {
                Utils.showAlert('Số điện thoại không hợp lệ. Ví dụ: 0912345678', 'error', 'auth-alert');
                return;
            }

            if (!Utils.validateCCCD(cccd)) {
                Utils.showAlert('Số CCCD phải có 9 hoặc 12 chữ số', 'error', 'auth-alert');
                return;
            }

            if (password.length < 6) {
                Utils.showAlert('Mật khẩu phải có ít nhất 6 ký tự', 'error', 'auth-alert');
                return;
            }
        }

        // Show loading state
        if (submitText) submitText.classList.add('hidden');
        if (loading) loading.classList.remove('hidden');

        // Disable form during submission
        const authForm = document.getElementById('auth-form');
        const inputs = authForm.querySelectorAll('input, select, button');
        inputs.forEach(input => input.disabled = true);

        try {
            let result;
            if (isLoginMode) {
                result = await ApiService.login(email, password);
            } else {
                const fullName = document.getElementById('auth-fullname').value.trim();
                const phone = document.getElementById('auth-phone').value.trim();
                const birthday = document.getElementById('auth-birthday').value;
                const cccd = document.getElementById('auth-cccd').value.trim();
                const department = document.getElementById('auth-department').value;
                const position = document.getElementById('auth-position').value.trim();

                result = await ApiService.register({
                    email,
                    password,
                    fullName,
                    phone,
                    birthday,
                    cccd,
                    department,
                    position
                });
            }

            this.setUser(result.user, result.token);
            this.hideAuthModal();
            
            if (result.user.role === 'manager') {
                window.location.href = '/admin';
            } else {
                Utils.showAlert('Đăng nhập thành công!', 'success');
                
                // Auto-fill booking form if on booking page
                if (window.location.pathname === '/booking') {
                    setTimeout(() => this.autoFillBookingForm(), 500);
                }
            }

        } catch (error) {
            console.error('Authentication error:', error);
            const errorMessage = ErrorHandler.handleAPIError(error, 'authentication');
            Utils.showAlert(errorMessage, 'error', 'auth-alert');
            
            // Shake animation for error
            const modalContent = document.querySelector('.modal-content');
            if (modalContent) {
                modalContent.style.animation = 'shake 0.5s ease-in-out';
                setTimeout(() => modalContent.style.animation = '', 500);
            }
        } finally {
            // Restore form state
            if (submitText) submitText.classList.remove('hidden');
            if (loading) loading.classList.add('hidden');
            
            inputs.forEach(input => input.disabled = false);
        }
    }

    autoFillBookingForm() {
        if (!this.currentUser) return;

        const fields = {
            'customer-name': 'fullName',
            'customer-phone': 'phone',
            'customer-email': 'email',
            'customer-birthday': 'birthday',
            'customer-cccd': 'cccd'
        };

        Object.entries(fields).forEach(([fieldId, userProperty]) => {
            const field = document.getElementById(fieldId);
            if (field && this.currentUser[userProperty]) {
                field.value = this.currentUser[userProperty];
            }
        });
    }

    setUser(user, token) {
        this.currentUser = user;
        this.token = token;
        
        localStorage.setItem('dakt_user', JSON.stringify(user));
        localStorage.setItem('dakt_token', token);
        
        this.updateAuthUI();
        
        // Update last activity timestamp
        localStorage.setItem('dakt_last_activity', Date.now());
    }

    logout() {
        this.currentUser = null;
        this.token = null;
        
        localStorage.removeItem('dakt_user');
        localStorage.removeItem('dakt_token');
        localStorage.removeItem('dakt_last_activity');
        
        this.updateAuthUI();
        
        // Clear any cached data
        ApiService.clearCache();
    }

    updateAuthUI() {
        const loginBtn = document.getElementById('login-btn');
        const userInfo = document.getElementById('user-info');

        if (this.currentUser) {
            if (loginBtn) loginBtn.classList.add('hidden');
            if (userInfo) {
                userInfo.classList.remove('hidden');
                userInfo.innerHTML = `
                    <div class="user-greeting">
                        <span>Xin chào, <strong>${this.currentUser.fullName}</strong></span>
                        ${this.currentUser.department ? `<small>${this.currentUser.department}</small>` : ''}
                    </div>
                    <div class="user-actions">
                        <a href="/profile" class="btn btn-secondary btn-sm" title="Tài khoản">
                            <span class="btn-icon">👤</span>
                            Tài khoản
                        </a>
                        <button onclick="authManager.logout()" class="btn btn-warning btn-sm" title="Đăng xuất">
                            <span class="btn-icon">🚪</span>
                            Đăng xuất
                        </button>
                    </div>
                `;
            }
        } else {
            if (loginBtn) loginBtn.classList.remove('hidden');
            if (userInfo) {
                userInfo.classList.add('hidden');
                userInfo.innerHTML = '';
            }
        }
    }

    resetAuthForm() {
        const authForm = document.getElementById('auth-form');
        const authAlert = document.getElementById('auth-alert');
        
        if (authForm) authForm.reset();
        if (authAlert) authAlert.innerHTML = '';
        
        // Reset to login mode
        const title = document.getElementById('auth-title');
        if (title && !title.textContent.includes('Đăng nhập')) {
            this.toggleAuthMode();
        }
    }

    // Check if user is authenticated
    isAuthenticated() {
        return !!this.currentUser && !!this.token;
    }

    // Check if user is manager
    isManager() {
        return this.isAuthenticated() && this.currentUser.role === 'manager';
    }
}

class BookingManager {
    constructor() {
        this.currentStep = 1;
        this.selectedVehicle = null;
        this.bookingData = {};
        this.availableVehicles = [];
        this.vehicleTypes = [];
        this.filters = {
            type: 'all',
            capacity: 'all',
            fuelType: 'all',
            priceRange: 'all'
        };
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setMinDates();
        this.loadVehicleTypes();
        this.setupRealTimeValidation();
        
        // Auto-fill form if user is logged in
        if (authManager.currentUser && window.location.pathname === '/booking') {
            setTimeout(() => authManager.autoFillBookingForm(), 100);
        }

        // Load settings for company info
        this.loadSettings();
    }

    async loadSettings() {
        try {
            const settings = await ApiService.getSettings();
            if (settings.companyName) {
                const companyNameElements = document.querySelectorAll('.company-name');
                companyNameElements.forEach(el => {
                    el.textContent = settings.companyName;
                });
            }
        } catch (error) {
            console.error('Failed to load settings:', error);
        }
    }

    setupEventListeners() {
        const searchForm = document.getElementById('booking-search-form');
        if (searchForm) {
            searchForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleSearch();
            });
        }

        // Real-time date validation
        const startTime = document.getElementById('start-time');
        const endTime = document.getElementById('end-time');
        
        [startTime, endTime].forEach(field => {
            if (field) {
                field.addEventListener('change', () => {
                    this.validateDateTime();
                });
            }
        });

        // Vehicle filters
        const filterElements = ['vehicle-type', 'vehicle-capacity', 'vehicle-fuel', 'vehicle-price'];
        filterElements.forEach(filterId => {
            const filter = document.getElementById(filterId);
            if (filter) {
                filter.addEventListener('change', (e) => {
                    const filterType = filterId.split('-')[1];
                    this.filters[filterType] = e.target.value;
                    this.applyFilters();
                });
            }
        });

        // Booking form submission
        const bookingForm = document.getElementById('booking-form');
        if (bookingForm) {
            bookingForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleBookingSubmit();
            });
        }
    }

    setupRealTimeValidation() {
        const dateInputs = ['start-time', 'end-time'];
        dateInputs.forEach(id => {
            const element = document.getElementById(id);
            if (element) {
                element.addEventListener('change', () => {
                    this.validateDateTime();
                });
            }
        });
    }

    async loadVehicleTypes() {
        try {
            this.vehicleTypes = await ApiService.getVehicleTypes();
            this.populateVehicleFilters();
        } catch (error) {
            console.error('Failed to load vehicle types:', error);
        }
    }

    populateVehicleFilters() {
        // Type filter
        const typeFilter = document.getElementById('vehicle-type');
        if (typeFilter && this.vehicleTypes.length > 0) {
            typeFilter.innerHTML = '<option value="all">Tất cả loại xe</option>';
            this.vehicleTypes.forEach(type => {
                const option = document.createElement('option');
                option.value = type;
                option.textContent = this.getVehicleTypeLabel(type);
                typeFilter.appendChild(option);
            });
        }

        // Capacity filter
        const capacityFilter = document.getElementById('vehicle-capacity');
        if (capacityFilter) {
            const capacities = [
                { value: 'all', label: 'Tất cả số chỗ' },
                { value: '4', label: '4 chỗ' },
                { value: '5', label: '5 chỗ' },
                { value: '7', label: '7 chỗ trở lên' }
            ];
            
            capacities.forEach(capacity => {
                const option = document.createElement('option');
                option.value = capacity.value;
                option.textContent = capacity.label;
                capacityFilter.appendChild(option);
            });
        }

        // Fuel type filter
        const fuelFilter = document.getElementById('vehicle-fuel');
        if (fuelFilter) {
            const fuelTypes = [
                { value: 'all', label: 'Tất cả nhiên liệu' },
                { value: 'Xăng', label: 'Xăng' },
                { value: 'Dầu', label: 'Dầu' },
                { value: 'Điện', label: 'Điện' },
                { value: 'Hybrid', label: 'Hybrid' }
            ];
            
            fuelTypes.forEach(fuel => {
                const option = document.createElement('option');
                option.value = fuel.value;
                option.textContent = fuel.label;
                fuelFilter.appendChild(option);
            });
        }

        // Price filter
        const priceFilter = document.getElementById('vehicle-price');
        if (priceFilter) {
            const priceRanges = [
                { value: 'all', label: 'Tất cả mức giá' },
                { value: '0-50000', label: 'Dưới 50k/giờ' },
                { value: '50000-80000', label: '50k - 80k/giờ' },
                { value: '80000-100000', label: '80k - 100k/giờ' },
                { value: '100000-999999', label: 'Trên 100k/giờ' }
            ];
            
            priceRanges.forEach(range => {
                const option = document.createElement('option');
                option.value = range.value;
                option.textContent = range.label;
                priceFilter.appendChild(option);
            });
        }
    }

    getVehicleTypeLabel(type) {
        const labels = {
            'Sedan': 'Sedan',
            'SUV': 'SUV',
            'Pickup': 'Bán tải',
            'MPV': 'MPV'
        };
        return labels[type] || type;
    }

    setMinDates() {
        const now = new Date();
        const startTime = document.getElementById('start-time');
        const endTime = document.getElementById('end-time');
        
        // Set minimum to current time + 2 hours
        const minStartTime = new Date(now.getTime() + 2 * 60 * 60 * 1000);
        const minEndTime = new Date(now.getTime() + 4 * 60 * 60 * 1000);
        
        if (startTime) {
            startTime.min = minStartTime.toISOString().slice(0, 16);
            startTime.value = minStartTime.toISOString().slice(0, 16);
        }
        
        if (endTime) {
            endTime.min = minEndTime.toISOString().slice(0, 16);
            endTime.value = minEndTime.toISOString().slice(0, 16);
        }
    }

    validateDateTime() {
        const startTime = document.getElementById('start-time');
        const endTime = document.getElementById('end-time');
        const errorElement = document.getElementById('datetime-error');

        if (!startTime || !endTime) return false;

        const start = new Date(startTime.value);
        const end = new Date(endTime.value);
        const now = new Date();

        // Clear previous errors
        this.hideDateTimeError();

        if (start >= end) {
            this.showDateTimeError('Thời gian kết thúc phải sau thời gian bắt đầu');
            return false;
        }

        if (start < now) {
            this.showDateTimeError('Thời gian bắt đầu không được trong quá khứ');
            return false;
        }

        const durationMs = end - start;
        const durationHours = durationMs / (1000 * 60 * 60);

        if (durationHours < 2) {
            this.showDateTimeError('Thời gian thuê tối thiểu là 2 giờ');
            return false;
        }

        if (durationHours > 24 * 30) {
            this.showDateTimeError('Thời gian thuê tối đa là 30 ngày');
            return false;
        }

        return true;
    }

    showDateTimeError(message) {
        const errorElement = document.getElementById('datetime-error');
        if (errorElement) {
            errorElement.textContent = message;
            errorElement.classList.remove('hidden');
            errorElement.style.cssText = `
                color: var(--error-500);
                font-size: 0.875rem;
                margin-top: 0.5rem;
                padding: 0.5rem;
                background: var(--error-50);
                border-radius: 8px;
                border: 1px solid var(--error-200);
            `;
        }
    }

    hideDateTimeError() {
        const errorElement = document.getElementById('datetime-error');
        if (errorElement) {
            errorElement.classList.add('hidden');
            errorElement.textContent = '';
        }
    }

    applyFilters() {
        if (this.availableVehicles.length === 0) return;

        let filteredVehicles = [...this.availableVehicles];

        // Apply type filter
        if (this.filters.type !== 'all') {
            filteredVehicles = filteredVehicles.filter(vehicle => vehicle.type === this.filters.type);
        }

        // Apply capacity filter
        if (this.filters.capacity !== 'all') {
            filteredVehicles = filteredVehicles.filter(vehicle => {
                const capacity = vehicle.capacity;
                switch (this.filters.capacity) {
                    case '4': return capacity === 4;
                    case '5': return capacity === 5;
                    case '7': return capacity >= 7;
                    default: return true;
                }
            });
        }

        // Apply fuel type filter
        if (this.filters.fuelType !== 'all') {
            filteredVehicles = filteredVehicles.filter(vehicle => vehicle.fuelType === this.filters.fuelType);
        }

        // Apply price filter
        if (this.filters.priceRange !== 'all') {
            const [minPrice, maxPrice] = this.filters.priceRange.split('-').map(Number);
            filteredVehicles = filteredVehicles.filter(vehicle => 
                vehicle.pricePerHour >= minPrice && vehicle.pricePerHour <= maxPrice
            );
        }

        this.displayVehicles(filteredVehicles);
    }

    async handleSearch() {
        if (!this.validateDateTime()) {
            return;
        }

        const startTime = document.getElementById('start-time').value;
        const endTime = document.getElementById('end-time').value;
        const vehicleType = document.getElementById('vehicle-type').value;

        try {
            const searchButton = document.querySelector('#booking-search-form button[type="submit"]');
            const originalText = searchButton.textContent;
            
            searchButton.innerHTML = '<span class="loading loading-primary"></span> Đang tìm xe...';
            searchButton.disabled = true;

            const vehicles = await ApiService.getVehicles(
                startTime, 
                endTime, 
                vehicleType,
                this.filters.capacity,
                this.filters.fuelType,
                this.filters.priceRange
            );
            
            this.availableVehicles = vehicles;
            
            // Show filters
            const filtersElement = document.getElementById('vehicle-list-filters');
            if (filtersElement) {
                filtersElement.style.display = 'block';
            }
            
            this.applyFilters();
            
            searchButton.textContent = originalText;
            searchButton.disabled = false;

            if (vehicles.length > 0) {
                Utils.showAlert(`Tìm thấy ${vehicles.length} xe có sẵn`, 'success');
            } else {
                Utils.showAlert('Không có xe nào trống trong khoảng thời gian này. Vui lòng thử khoảng thời gian khác.', 'warning');
            }
        } catch (error) {
            const searchButton = document.querySelector('#booking-search-form button[type="submit"]');
            searchButton.textContent = 'Tìm xe';
            searchButton.disabled = false;
            
            const errorMessage = ErrorHandler.handleAPIError(error, 'vehicle search');
            Utils.showAlert(errorMessage, 'error');
        }
    }

    displayVehicles(vehicles) {
        const container = document.getElementById('vehicle-list');
        const noVehicles = document.getElementById('no-vehicles');
        
        if (!container) return;

        container.innerHTML = '';

        if (vehicles.length === 0) {
            if (noVehicles) noVehicles.classList.remove('hidden');
            return;
        }

        if (noVehicles) noVehicles.classList.add('hidden');

        vehicles.forEach(vehicle => {
            const vehicleCard = this.createVehicleCard(vehicle);
            container.appendChild(vehicleCard);
        });
    }

    createVehicleCard(vehicle) {
        const card = document.createElement('div');
        card.className = `vehicle-card ${this.selectedVehicle?.id === vehicle.id ? 'selected' : ''}`;
        
        // Calculate duration and price
        const start = new Date(document.getElementById('start-time').value);
        const end = new Date(document.getElementById('end-time').value);
        const durationMs = end - start;
        const durationHours = Math.ceil(durationMs / (1000 * 60 * 60));
        
        // Tính giá với giảm giá
        let totalPrice = durationHours * vehicle.pricePerHour;
        let discountText = '';
        
        if (durationHours > 72) {
            totalPrice *= 0.8;
            discountText = '<div class="discount-badge">🎉 Giảm 20%</div>';
        } else if (durationHours > 24) {
            totalPrice *= 0.9;
            discountText = '<div class="discount-badge">🎉 Giảm 10%</div>';
        }
        
        totalPrice = Math.round(totalPrice);

        // Xác định badge cho xe xanh
        const greenBadge = vehicle.fuelType === 'Điện' || vehicle.fuelType === 'Hybrid' ? 
            '<div class="green-badge">🌱 Xe xanh</div>' : '';

        card.innerHTML = `
            ${discountText}
            ${greenBadge}
            
            <div class="vehicle-header">
                <div class="vehicle-info">
                    <h4 class="vehicle-model">${vehicle.model}</h4>
                    <div class="vehicle-license">${vehicle.licensePlate}</div>
                </div>
                <div class="vehicle-price">
                    ${vehicle.pricePerHour.toLocaleString()} VNĐ/giờ
                </div>
            </div>
            
            <div class="vehicle-specs">
                <div class="spec-item">
                    <span class="spec-icon">🚗</span>
                    <span class="spec-label">${vehicle.type}</span>
                </div>
                <div class="spec-item">
                    <span class="spec-icon">👥</span>
                    <span class="spec-label">${vehicle.capacity} chỗ</span>
                </div>
                <div class="spec-item">
                    <span class="spec-icon">⛽</span>
                    <span class="spec-label">${vehicle.fuelType}</span>
                </div>
                <div class="spec-item">
                    <span class="spec-icon">⚙️</span>
                    <span class="spec-label">${vehicle.transmission}</span>
                </div>
            </div>

            ${vehicle.features && vehicle.features.length > 0 ? `
                <div class="vehicle-features">
                    <div class="features-title">Tính năng nổi bật:</div>
                    <div class="features-list">
                        ${vehicle.features.slice(0, 4).map(feature => {
                            const isGreenFeature = feature.includes('Hybrid') || feature.includes('Điện') || feature.includes('Xanh');
                            return `<span class="feature-tag ${isGreenFeature ? 'green' : ''}">${feature}</span>`;
                        }).join('')}
                        ${vehicle.features.length > 4 ? 
                            `<span class="feature-tag">+${vehicle.features.length - 4} tính năng</span>` : ''
                        }
                    </div>
                </div>
            ` : ''}

            <div class="vehicle-footer">
                <div class="vehicle-location">
                    <span class="location-icon">📍</span>
                    ${vehicle.location}
                </div>
                <div class="vehicle-total">
                    <div class="duration">${durationHours} giờ</div>
                    <div class="total-price">${totalPrice.toLocaleString()} VNĐ</div>
                </div>
            </div>

            <div class="vehicle-status status-${vehicle.isAvailable ? 'available' : 'unavailable'}">
                ${vehicle.isAvailable ? '🟢 CÓ SẴN' : '🔴 KHÔNG KHẢ DỤNG'}
            </div>
        `;
        
        if (vehicle.isAvailable) {
            card.addEventListener('click', () => this.selectVehicle(vehicle, card));
            card.style.cursor = 'pointer';
        } else {
            card.style.cursor = 'not-allowed';
            card.style.opacity = '0.7';
        }
        
        return card;
    }

    selectVehicle(vehicle, card) {
        document.querySelectorAll('.vehicle-card').forEach(c => {
            c.classList.remove('selected');
            c.style.transform = 'scale(1)';
        });
        
        card.classList.add('selected');
        card.style.transform = 'scale(1.02)';
        this.selectedVehicle = vehicle;
        
        // Thêm hiệu ứng visual
        card.animate([
            { transform: 'scale(1)' },
            { transform: 'scale(1.05)' },
            { transform: 'scale(1.02)' }
        ], {
            duration: 300,
            easing: 'ease-out'
        });
        
        // Hiển thị form đặt xe
        this.showBookingForm(vehicle);
    }

    showBookingForm(vehicle) {
        const bookingForm = document.getElementById('booking-form-container');
        if (bookingForm) {
            bookingForm.classList.remove('hidden');
            
            // Cuộn đến form
            bookingForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
            
            // Tính toán và hiển thị tổng giá
            this.updateBookingSummary(vehicle);
        }
    }

    updateBookingSummary(vehicle) {
        const start = new Date(document.getElementById('start-time').value);
        const end = new Date(document.getElementById('end-time').value);
        const durationHours = Math.ceil((end - start) / (1000 * 60 * 60));
        
        let totalPrice = durationHours * vehicle.pricePerHour;
        let discount = 0;
        
        if (durationHours > 72) {
            discount = 0.2;
            totalPrice *= 0.8;
        } else if (durationHours > 24) {
            discount = 0.1;
            totalPrice *= 0.9;
        }
        
        totalPrice = Math.round(totalPrice);

        const summaryElement = document.getElementById('booking-summary');
        if (summaryElement) {
            summaryElement.innerHTML = `
                <div class="booking-summary-card">
                    <h4>📋 Tóm tắt đơn đặt</h4>
                    <div class="summary-item">
                        <span>Xe:</span>
                        <span><strong>${vehicle.licensePlate}</strong> - ${vehicle.model}</span>
                    </div>
                    <div class="summary-item">
                        <span>Thời gian:</span>
                        <span>${durationHours} giờ</span>
                    </div>
                    <div class="summary-item">
                        <span>Giá gốc:</span>
                        <span>${(durationHours * vehicle.pricePerHour).toLocaleString()} VNĐ</span>
                    </div>
                    ${discount > 0 ? `
                        <div class="summary-item text-success">
                            <span>Giảm giá ${discount * 100}%:</span>
                            <span>-${((durationHours * vehicle.pricePerHour) * discount).toLocaleString()} VNĐ</span>
                        </div>
                    ` : ''}
                    <div class="summary-item total">
                        <span><strong>Tổng cộng:</strong></span>
                        <span><strong class="total-price">${totalPrice.toLocaleString()} VNĐ</strong></span>
                    </div>
                </div>
            `;
        }
    }

    async handleBookingSubmit() {
        if (!authManager.isAuthenticated()) {
            Utils.showAlert('Vui lòng đăng nhập để đặt xe', 'warning');
            authManager.showAuthModal();
            return;
        }

        if (!this.selectedVehicle) {
            Utils.showAlert('Vui lòng chọn xe trước khi đặt', 'warning');
            return;
        }

        const formData = new FormData(document.getElementById('booking-form'));
        const bookingData = {
            vehicleId: this.selectedVehicle.id,
            startTime: document.getElementById('start-time').value,
            endTime: document.getElementById('end-time').value,
            customerName: formData.get('customer-name'),
            customerPhone: formData.get('customer-phone'),
            customerEmail: formData.get('customer-email'),
            customerBirthday: formData.get('customer-birthday'),
            customerCCCD: formData.get('customer-cccd'),
            purpose: formData.get('purpose'),
            notes: formData.get('notes')
        };

        // Validation
        if (!bookingData.customerName || !bookingData.customerPhone || !bookingData.customerEmail) {
            Utils.showAlert('Vui lòng điền đầy đủ thông tin liên hệ', 'error');
            return;
        }

        if (!Utils.validatePhone(bookingData.customerPhone)) {
            Utils.showAlert('Số điện thoại không hợp lệ', 'error');
            return;
        }

        if (!Utils.validateEmail(bookingData.customerEmail)) {
            Utils.showAlert('Email không hợp lệ', 'error');
            return;
        }

        const submitButton = document.querySelector('#booking-form button[type="submit"]');
        const originalText = submitButton.textContent;

        try {
            submitButton.innerHTML = '<span class="loading"></span> Đang đặt xe...';
            submitButton.disabled = true;

            const result = await ApiService.createBooking(bookingData);
            
            Utils.showAlert(result.message, 'success');
            
            // Reset form
            this.resetForm();
            
            // Redirect to profile page after successful booking
            setTimeout(() => {
                window.location.href = '/profile';
            }, 2000);

        } catch (error) {
            submitButton.textContent = originalText;
            submitButton.disabled = false;
            
            const errorMessage = ErrorHandler.handleAPIError(error, 'booking creation');
            Utils.showAlert(errorMessage, 'error');
        }
    }

    resetForm() {
        this.selectedVehicle = null;
        this.availableVehicles = [];
        
        const bookingForm = document.getElementById('booking-form-container');
        if (bookingForm) bookingForm.classList.add('hidden');
        
        const vehicleCards = document.querySelectorAll('.vehicle-card');
        vehicleCards.forEach(card => {
            card.classList.remove('selected');
            card.style.transform = 'scale(1)';
        });
        
        // Reset filters
        this.filters = { type: 'all', capacity: 'all', fuelType: 'all', priceRange: 'all' };
        const filterElements = document.querySelectorAll('#vehicle-list-filters select');
        filterElements.forEach(select => {
            select.value = 'all';
        });
    }
}

class ThemeManager {
    constructor() {
        this.currentTheme = localStorage.getItem('dakt_theme') || 
                           (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        this.init();
    }

    init() {
        this.applyTheme();
        this.setupEventListeners();
        this.setupSystemThemeListener();
    }

    setupEventListeners() {
        const themeToggle = document.getElementById('theme-toggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', () => {
                this.toggle();
            });
            
            // Add keyboard support
            themeToggle.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this.toggle();
                }
            });
        }
    }

    setupSystemThemeListener() {
        // Listen for system theme changes
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
            if (!localStorage.getItem('dakt_theme')) {
                this.currentTheme = e.matches ? 'dark' : 'light';
                this.applyTheme();
            }
        });
    }

    toggle() {
        this.currentTheme = this.currentTheme === 'light' ? 'dark' : 'light';
        localStorage.setItem('dakt_theme', this.currentTheme);
        this.applyTheme();
        
        // Provide feedback
        Utils.showAlert(`Đã chuyển sang chế độ ${this.currentTheme === 'dark' ? 'tối' : 'sáng'}`, 'success');
    }

    applyTheme() {
        document.body.setAttribute('data-theme', this.currentTheme);
        
        const themeBtn = document.getElementById('theme-toggle');
        if (themeBtn) {
            const isDark = this.currentTheme === 'dark';
            themeBtn.innerHTML = isDark ? '🌙' : '🌞';
            themeBtn.setAttribute('aria-label', 
                isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'
            );
            themeBtn.title = isDark ? 'Chế độ tối' : 'Chế độ sáng';
        }
        
        // Update meta theme-color for mobile browsers
        const metaThemeColor = document.querySelector('meta[name="theme-color"]');
        if (metaThemeColor) {
            metaThemeColor.setAttribute('content', 
                this.currentTheme === 'dark' ? '#0f172a' : '#ffffff'
            );
        }
    }
}

class Utils {
    static showAlert(message, type = 'info', containerId = 'alert-container') {
        let container = document.getElementById(containerId);
        if (!container) {
            // Tạo container nếu chưa có
            container = document.createElement('div');
            container.id = 'alert-container';
            container.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                z-index: 9999;
                max-width: 400px;
            `;
            document.body.appendChild(container);
        }

        const alert = document.createElement('div');
        alert.className = `alert alert-${type}`;
        alert.style.cssText = `
            background: ${this.getAlertColor(type)};
            color: white;
            padding: 1rem 1.5rem;
            border-radius: 12px;
            margin-bottom: 0.5rem;
            box-shadow: var(--shadow-lg);
            animation: slideInRight 0.3s ease-out;
        `;
        
        alert.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: space-between;">
                <span>${message}</span>
                <button onclick="this.parentElement.parentElement.remove()" 
                        style="background: none; border: none; color: white; cursor: pointer; margin-left: 1rem; font-size: 1.25rem;">
                    ✕
                </button>
            </div>
        `;
        
        container.appendChild(alert);
        
        // Auto remove after 5 seconds
        setTimeout(() => {
            if (alert.parentNode) {
                alert.style.animation = 'slideOutRight 0.3s ease-in';
                setTimeout(() => alert.remove(), 300);
            }
        }, 5000);
    }

    static getAlertColor(type) {
        const colors = {
            success: 'var(--success-500)',
            error: 'var(--error-500)',
            warning: 'var(--warning-500)',
            info: 'var(--primary-500)'
        };
        return colors[type] || colors.info;
    }

    static validatePhone(phone) {
        const phoneRegex = /^(03|05|07|08|09)[0-9]{8}$/;
        return phoneRegex.test(phone.replace(/\s/g, ''));
    }

    static validateCCCD(cccd) {
        const cccdRegex = /^[0-9]{9}$|^[0-9]{12}$/;
        return cccdRegex.test(cccd);
    }

    static validateEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    static formatCurrency(amount) {
        return new Intl.NumberFormat('vi-VN', {
            style: 'currency',
            currency: 'VND',
            minimumFractionDigits: 0
        }).format(amount);
    }

    static formatDate(dateString) {
        return new Date(dateString).toLocaleDateString('vi-VN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
    }

    static formatDateTime(dateString) {
        return new Date(dateString).toLocaleString('vi-VN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    static debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }
}

// Global initialization
document.addEventListener('DOMContentLoaded', function() {
    // Initialize core managers
    window.themeManager = new ThemeManager();
    window.authManager = new AuthManager();
    
    // Only initialize BookingManager on booking page
    if (window.location.pathname === '/booking') {
        window.bookingManager = new BookingManager();
    }
    
    window.Utils = Utils;

    // Add global error handler
    window.addEventListener('error', function(e) {
        console.error('Global error:', e.error);
        Utils.showAlert('Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.', 'error');
    });

    window.addEventListener('unhandledrejection', function(e) {
        console.error('Unhandled promise rejection:', e.reason);
        Utils.showAlert('Lỗi ứng dụng: ' + (e.reason?.message || 'Không xác định'), 'error');
    });

    // Network status monitoring
    window.addEventListener('online', function() {
        Utils.showAlert('Kết nối internet đã được khôi phục', 'success');
    });

    window.addEventListener('offline', function() {
        Utils.showAlert('Mất kết nối internet. Một số tính năng có thể không hoạt động.', 'warning');
    });

    console.log('🚀 DAKT Rental System initialized successfully');
});

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOutRight {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
    
    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-5px); }
        75% { transform: translateX(5px); }
    }
    
    .pulse {
        animation: pulse 2s infinite;
    }
    
    @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.7; }
    }
`;
document.head.appendChild(style);
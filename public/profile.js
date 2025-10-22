class ProfileManager {
    constructor() {
        this.userProfile = null;
        this.userBookings = [];
        this.currentFilter = 'all';
        this.init();
    }

    init() {
        this.checkAuth();
        this.setupEventListeners();
        this.loadUserProfile();
        this.loadUserBookings();
        this.loadDepartments();
    }

    checkAuth() {
        const user = JSON.parse(localStorage.getItem('dakt_user') || 'null');
        const token = localStorage.getItem('dakt_token');

        if (!user || !token) {
            window.location.href = '/';
            return;
        }

        // Nếu là admin, chuyển hướng đến trang admin
        if (user.role === 'manager') {
            window.location.href = '/admin';
            return;
        }
    }

    setupEventListeners() {
        // Edit profile
        const editProfileBtn = document.getElementById('edit-profile-btn');
        if (editProfileBtn) {
            editProfileBtn.addEventListener('click', () => {
                this.showEditForm();
            });
        }

        // Save profile
        const saveProfileBtn = document.getElementById('save-profile-btn');
        if (saveProfileBtn) {
            saveProfileBtn.addEventListener('click', () => {
                this.saveProfile();
            });
        }

        // Cancel edit
        const cancelEditBtn = document.getElementById('cancel-edit-btn');
        if (cancelEditBtn) {
            cancelEditBtn.addEventListener('click', () => {
                this.hideEditForm();
            });
        }

        // Refresh bookings
        const refreshBookingsBtn = document.getElementById('refresh-bookings');
        if (refreshBookingsBtn) {
            refreshBookingsBtn.addEventListener('click', () => {
                this.loadUserBookings();
                Utils.showAlert('Đã làm mới danh sách đơn đặt', 'success');
            });
        }

        // Booking filter
        const bookingFilter = document.getElementById('booking-filter');
        if (bookingFilter) {
            bookingFilter.addEventListener('change', (e) => {
                this.currentFilter = e.target.value;
                this.displayUserBookings();
            });
        }
    }

    async loadUserProfile() {
        try {
            const profile = await ApiService.getUserProfile();
            this.userProfile = profile;
            this.displayUserProfile();
        } catch (error) {
            console.error('Failed to load user profile:', error);
            Utils.showAlert('Lỗi khi tải thông tin cá nhân', 'error');
        }
    }

    async loadDepartments() {
        try {
            const departments = await ApiService.getDepartments();
            this.populateDepartmentSelect(departments);
        } catch (error) {
            console.error('Failed to load departments:', error);
        }
    }

    populateDepartmentSelect(departments) {
        const editDepartment = document.getElementById('edit-department');
        if (editDepartment && departments.length > 0) {
            editDepartment.innerHTML = '<option value="">Chọn phòng ban</option>';
            departments.forEach(dept => {
                const option = document.createElement('option');
                option.value = dept.id;
                option.textContent = dept.name;
                editDepartment.appendChild(option);
            });

            // Set current department if exists
            if (this.userProfile && this.userProfile.department) {
                const currentDept = departments.find(d => d.name === this.userProfile.department);
                if (currentDept) {
                    editDepartment.value = currentDept.id;
                }
            }
        }
    }

    displayUserProfile() {
        if (!this.userProfile) return;

        // Display profile info
        const elements = {
            'profile-name': this.userProfile.fullName || '-',
            'profile-email': this.userProfile.email || '-',
            'profile-phone': this.userProfile.phone || '-',
            'profile-birthday': this.userProfile.birthday ? 
                new Date(this.userProfile.birthday).toLocaleDateString('vi-VN') : '-',
            'profile-cccd': this.userProfile.cccd || '-',
            'profile-department': this.userProfile.department || '-',
            'profile-position': this.userProfile.position || '-'
        };

        Object.entries(elements).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        });

        // Fill edit form
        const editElements = {
            'edit-name': this.userProfile.fullName || '',
            'edit-phone': this.userProfile.phone || '',
            'edit-birthday': this.userProfile.birthday || '',
            'edit-cccd': this.userProfile.cccd || '',
            'edit-position': this.userProfile.position || ''
        };

        Object.entries(editElements).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.value = value;
        });
    }

    showEditForm() {
        const profileInfo = document.getElementById('user-profile');
        const editForm = document.getElementById('edit-profile-form');

        if (profileInfo) profileInfo.classList.add('hidden');
        if (editForm) editForm.classList.remove('hidden');
    }

    hideEditForm() {
        const profileInfo = document.getElementById('user-profile');
        const editForm = document.getElementById('edit-profile-form');

        if (profileInfo) profileInfo.classList.remove('hidden');
        if (editForm) editForm.classList.add('hidden');
    }

    async saveProfile() {
        const name = document.getElementById('edit-name').value;
        const phone = document.getElementById('edit-phone').value;
        const birthday = document.getElementById('edit-birthday').value;
        const cccd = document.getElementById('edit-cccd').value;
        const department = document.getElementById('edit-department').value;
        const position = document.getElementById('edit-position').value;

        // Validation
        if (!name || !phone || !birthday || !cccd) {
            Utils.showAlert('Vui lòng điền đầy đủ thông tin bắt buộc', 'error');
            return;
        }

        if (!Utils.validatePhone(phone)) {
            Utils.showAlert('Số điện thoại không hợp lệ', 'error');
            return;
        }

        if (!Utils.validateCCCD(cccd)) {
            Utils.showAlert('Số CCCD không hợp lệ', 'error');
            return;
        }

        try {
            const departments = await ApiService.getDepartments();
            const departmentName = departments.find(d => d.id == department)?.name || '';

            const result = await ApiService.updateUserProfile({
                fullName: name,
                phone: phone,
                birthday: birthday,
                cccd: cccd,
                department: departmentName,
                position: position
            });

            this.userProfile = result.user;
            this.displayUserProfile();
            this.hideEditForm();
            
            // Update auth manager's current user
            authManager.currentUser = result.user;
            localStorage.setItem('dakt_user', JSON.stringify(result.user));
            authManager.updateAuthUI();

            Utils.showAlert('Cập nhật thông tin thành công', 'success');
        } catch (error) {
            console.error('Failed to update profile:', error);
            const errorMessage = ErrorHandler.handleAPIError(error, 'profile update');
            Utils.showAlert(errorMessage, 'error');
        }
    }

    async loadUserBookings() {
        try {
            const bookings = await ApiService.getBookings();
            this.userBookings = bookings.bookings || bookings;
            this.displayUserBookings();
        } catch (error) {
            console.error('Failed to load user bookings:', error);
            const errorMessage = ErrorHandler.handleAPIError(error, 'bookings load');
            Utils.showAlert(errorMessage, 'error');
        }
    }

    displayUserBookings() {
        const bookingsList = document.getElementById('bookings-list');
        const noBookings = document.getElementById('no-bookings');

        if (!bookingsList) return;

        bookingsList.innerHTML = '';

        // Filter bookings
        let filteredBookings = this.userBookings;
        if (this.currentFilter !== 'all') {
            filteredBookings = this.userBookings.filter(booking => booking.status === this.currentFilter);
        }

        if (filteredBookings.length === 0) {
            if (noBookings) noBookings.classList.remove('hidden');
            return;
        }

        if (noBookings) noBookings.classList.add('hidden');

        filteredBookings.forEach(booking => {
            const bookingElement = this.createBookingElement(booking);
            bookingsList.appendChild(bookingElement);
        });
    }

    createBookingElement(booking) {
        const element = document.createElement('div');
        element.className = 'booking-item';
        
        const startDate = new Date(booking.startTime).toLocaleDateString('vi-VN');
        const endDate = new Date(booking.endTime).toLocaleDateString('vi-VN');
        const createdAt = new Date(booking.createdAt).toLocaleDateString('vi-VN');

        // Check if vehicle is green
        const isGreenVehicle = booking.vehicleType && 
            (booking.vehicleType.includes('Hybrid') || booking.vehicleType.includes('Điện'));

        element.innerHTML = `
            <div class="booking-header">
                <div class="booking-vehicle">
                    ${booking.vehicleLicense} - ${booking.vehicleModel}
                    ${isGreenVehicle ? '<span class="green-badge-small">🌱 Xe xanh</span>' : ''}
                </div>
                <span class="status-badge status-${booking.status}">
                    ${this.getStatusText(booking.status)}
                </span>
            </div>
            <div class="booking-details">
                <div>
                    <strong>Thời gian:</strong><br>
                    ${startDate} → ${endDate}<br>
                    <small>${booking.durationHours} giờ</small>
                </div>
                <div>
                    <strong>Chi phí:</strong><br>
                    ${booking.totalPrice.toLocaleString()} VNĐ
                </div>
                <div>
                    <strong>Mục đích:</strong><br>
                    ${this.getPurposeText(booking.purpose)}
                </div>
            </div>
            ${booking.managerNote ? `
                <div class="manager-note">
                    <strong>💬 Ghi chú của quản lý:</strong><br>
                    ${booking.managerNote}
                </div>
            ` : ''}
            <div class="booking-footer">
                <small>Đăng ký: ${createdAt}</small>
                ${booking.status === 'pending' ? 
                    '<span class="pending-notice">⏳ Đang chờ xác nhận</span>' : ''}
            </div>
        `;

        return element;
    }

    getStatusText(status) {
        const statusMap = {
            'pending': 'Chờ xác nhận',
            'confirmed': 'Đã xác nhận',
            'completed': 'Đã hoàn thành',
            'cancelled': 'Đã hủy'
        };
        return statusMap[status] || status;
    }

    getPurposeText(purpose) {
        const purposes = {
            'cong-viec': 'Công việc',
            'du-lich': 'Du lịch',
            'gia-dinh': 'Gia đình',
            'khac': 'Khác'
        };
        return purposes[purpose] || purpose || 'Không xác định';
    }
}

// Initialize profile manager
const profileManager = new ProfileManager();
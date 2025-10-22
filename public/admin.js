class AdminApp {
    constructor() {
        this.bookings = [];
        this.stats = {};
        this.systemLogs = [];
        this.currentEditingNote = null;
        this.currentPage = 1;
        this.itemsPerPage = 10;
        this.currentFilter = 'all';
        this.searchQuery = '';
        this.init();
    }

    init() {
        this.checkAuth();
        this.setupEventListeners();
        this.loadData();
        this.setupTheme();
    }

    checkAuth() {
        const user = JSON.parse(localStorage.getItem('dakt_user') || 'null');
        const token = localStorage.getItem('dakt_token');

        if (!user || !token || user.role !== 'manager') {
            window.location.href = '/';
            return;
        }

        document.getElementById('user-name').textContent = user.fullName;
    }

    setupEventListeners() {
        // Logout
        document.getElementById('logout-btn').addEventListener('click', () => {
            localStorage.removeItem('dakt_user');
            localStorage.removeItem('dakt_token');
            window.location.href = '/';
        });

        // Refresh
        document.getElementById('refresh-btn').addEventListener('click', () => {
            this.loadData();
        });

        // Export
        document.getElementById('export-btn').addEventListener('click', () => {
            this.exportReport();
        });

        // View logs
        document.getElementById('view-logs-btn').addEventListener('click', () => {
            this.showSystemLogs();
        });

        // Note modal
        document.getElementById('close-note-modal').addEventListener('click', () => {
            this.closeNoteModal();
        });

        document.getElementById('save-note').addEventListener('click', () => {
            this.saveNote();
        });

        document.getElementById('cancel-note').addEventListener('click', () => {
            this.closeNoteModal();
        });

        // Logs modal
        document.getElementById('close-logs-modal').addEventListener('click', () => {
            this.closeLogsModal();
        });

        document.getElementById('close-logs').addEventListener('click', () => {
            this.closeLogsModal();
        });

        // Close modals when clicking outside
        document.getElementById('note-modal').addEventListener('click', (e) => {
            if (e.target === document.getElementById('note-modal')) {
                this.closeNoteModal();
            }
        });

        document.getElementById('logs-modal').addEventListener('click', (e) => {
            if (e.target === document.getElementById('logs-modal')) {
                this.closeLogsModal();
            }
        });

        // Bookings filter and search
        document.getElementById('bookings-filter').addEventListener('change', (e) => {
            this.currentFilter = e.target.value;
            this.currentPage = 1;
            this.renderBookings();
        });

        document.getElementById('bookings-search').addEventListener('input', (e) => {
            this.searchQuery = e.target.value.toLowerCase();
            this.currentPage = 1;
            this.renderBookings();
        });

        // Pagination
        document.getElementById('prev-page').addEventListener('click', () => {
            if (this.currentPage > 1) {
                this.currentPage--;
                this.renderBookings();
            }
        });

        document.getElementById('next-page').addEventListener('click', () => {
            if (this.currentPage < this.totalPages) {
                this.currentPage++;
                this.renderBookings();
            }
        });
    }

    setupTheme() {
        const currentTheme = localStorage.getItem('dakt_theme') || 'light';
        document.body.setAttribute('data-theme', currentTheme);
        
        const themeBtn = document.getElementById('theme-toggle');
        if (themeBtn) {
            themeBtn.textContent = currentTheme === 'dark' ? '🌙' : '🌞';
            themeBtn.addEventListener('click', () => {
                const newTheme = currentTheme === 'light' ? 'dark' : 'light';
                localStorage.setItem('dakt_theme', newTheme);
                document.body.setAttribute('data-theme', newTheme);
                themeBtn.textContent = newTheme === 'dark' ? '🌙' : '🌞';
            });
        }
    }

    async loadData() {
        try {
            const [bookingsData, stats, logs] = await Promise.all([
                ApiService.getBookings('all', this.currentPage, this.itemsPerPage),
                ApiService.getStats(),
                this.loadSystemLogs()
            ]);

            this.bookings = bookingsData.bookings || bookingsData;
            this.totalBookings = bookingsData.total || this.bookings.length;
            this.totalPages = bookingsData.totalPages || Math.ceil(this.totalBookings / this.itemsPerPage);
            
            this.stats = stats;
            this.systemLogs = logs;

            this.updateStats();
            this.renderBookings();
            this.showNotification('Đã tải dữ liệu mới nhất', 'success');
        } catch (error) {
            console.error('Failed to load data:', error);
            const errorMessage = ErrorHandler.handleAPIError(error, 'data load');
            this.showNotification(errorMessage, 'error');
        }
    }

    async loadSystemLogs() {
        try {
            // This would typically come from an API endpoint
            // For now, we'll return a mock or empty array
            return [];
        } catch (error) {
            console.error('Failed to load system logs:', error);
            return [];
        }
    }

    updateStats() {
        // Update main stats
        const statElements = {
            'total-bookings': this.stats.totalBookings || 0,
            'pending-bookings': this.stats.pendingBookings || 0,
            'confirmed-bookings': this.stats.confirmedBookings || 0,
            'completed-bookings': this.stats.completedBookings || 0,
            'cancelled-bookings': this.stats.cancelledBookings || 0,
            'total-revenue': this.formatCurrency(this.stats.totalRevenue || 0),
            'total-users': this.stats.totalUsers || 0,
            'available-vehicles': this.stats.availableVehicles || 0,
            'green-vehicles': this.stats.greenVehicles || 0,
            'green-bookings': this.stats.greenBookings || 0
        };

        Object.entries(statElements).forEach(([id, value]) => {
            const element = document.getElementById(id);
            if (element) element.textContent = value;
        });

        // Calculate green percentage
        const greenPercentage = this.stats.totalBookings ? 
            Math.round((this.stats.greenBookings / this.stats.totalBookings) * 100) : 0;
        document.getElementById('green-percentage').textContent = `${greenPercentage}%`;
    }

    renderBookings() {
        const tbody = document.getElementById('bookings-tbody');
        const noBookings = document.getElementById('no-bookings');
        const pagination = document.getElementById('pagination');
        
        tbody.innerHTML = '';

        // Filter and search bookings
        let filteredBookings = this.bookings;
        
        // Apply status filter
        if (this.currentFilter !== 'all') {
            filteredBookings = filteredBookings.filter(booking => booking.status === this.currentFilter);
        }
        
        // Apply search
        if (this.searchQuery) {
            filteredBookings = filteredBookings.filter(booking => 
                booking.customerName.toLowerCase().includes(this.searchQuery) ||
                booking.customerPhone.includes(this.searchQuery) ||
                booking.vehicleLicense.toLowerCase().includes(this.searchQuery) ||
                booking.vehicleModel.toLowerCase().includes(this.searchQuery)
            );
        }

        if (filteredBookings.length === 0) {
            noBookings.classList.remove('hidden');
            pagination.classList.add('hidden');
            return;
        }

        noBookings.classList.add('hidden');
        pagination.classList.remove('hidden');

        // Pagination calculations
        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        const paginatedBookings = filteredBookings.slice(startIndex, endIndex);

        paginatedBookings.forEach(booking => {
            const row = document.createElement('tr');
            row.className = 'booking-row';
            
            const startDate = new Date(booking.startTime).toLocaleDateString('vi-VN');
            const endDate = new Date(booking.endTime).toLocaleDateString('vi-VN');
            const createdAt = new Date(booking.createdAt).toLocaleDateString('vi-VN');

            // Check if vehicle is green
            const isGreenVehicle = booking.vehicleType && 
                (booking.vehicleType.includes('Hybrid') || booking.vehicleType.includes('Điện'));

            row.innerHTML = `
                <td>#${booking.id}</td>
                <td class="customer-info">
                    <strong>${booking.customerName}</strong><br>
                    <small>Ngày sinh: ${new Date(booking.customerBirthday).toLocaleDateString('vi-VN')}</small><br>
                    <small>CCCD: ${booking.customerCCCD}</small>
                </td>
                <td>
                    📞 ${booking.customerPhone}<br>
                    📧 ${booking.customerEmail}
                </td>
                <td class="vehicle-info">
                    <strong>${booking.vehicleLicense}</strong>
                    ${isGreenVehicle ? '<span class="green-badge-table">🌱</span>' : ''}<br>
                    ${booking.vehicleModel}<br>
                    <small>Thời lượng: ${booking.durationHours} giờ</small><br>
                    <small>💰 ${booking.totalPrice.toLocaleString()} VNĐ</small>
                </td>
                <td class="time-info">
                    <strong>Bắt đầu:</strong> ${startDate}<br>
                    <strong>Kết thúc:</strong> ${endDate}<br>
                    <small>Đăng ký: ${createdAt}</small>
                </td>
                <td>
                    <span class="status-badge status-${booking.status}">
                        ${this.getStatusText(booking.status)}
                    </span>
                </td>
                <td>
                    <div class="note-content">${booking.managerNote || 'Chưa có ghi chú'}</div>
                    <button class="btn-secondary btn-sm" onclick="adminApp.openNoteModal(${booking.id})" style="margin-top: 5px;">
                        ✏️ Chỉnh sửa
                    </button>
                </td>
                <td>
                    <select class="status-select" data-booking-id="${booking.id}" style="width: 100%; padding: 5px; border-radius: 4px; border: 1px solid var(--border-color);">
                        <option value="pending" ${booking.status === 'pending' ? 'selected' : ''}>Chờ xác nhận</option>
                        <option value="confirmed" ${booking.status === 'confirmed' ? 'selected' : ''}>Đã xác nhận</option>
                        <option value="completed" ${booking.status === 'completed' ? 'selected' : ''}>Đã hoàn thành</option>
                        <option value="cancelled" ${booking.status === 'cancelled' ? 'selected' : ''}>Đã hủy</option>
                    </select>
                </td>
            `;
            
            tbody.appendChild(row);
        });

        // Add event listeners for status changes
        document.querySelectorAll('.status-select').forEach(select => {
            select.addEventListener('change', (e) => {
                this.updateBookingStatus(parseInt(e.target.dataset.bookingId), e.target.value);
            });
        });

        // Update pagination info
        this.updatePaginationInfo(filteredBookings.length);
    }

    updatePaginationInfo(totalItems) {
        const startItem = (this.currentPage - 1) * this.itemsPerPage + 1;
        const endItem = Math.min(startItem + this.itemsPerPage - 1, totalItems);

        document.getElementById('page-start').textContent = startItem;
        document.getElementById('page-end').textContent = endItem;
        document.getElementById('total-items').textContent = totalItems;
        document.getElementById('current-page').textContent = this.currentPage;
        document.getElementById('total-pages').textContent = this.totalPages;

        // Update button states
        document.getElementById('prev-page').disabled = this.currentPage === 1;
        document.getElementById('next-page').disabled = this.currentPage === this.totalPages;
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

    async updateBookingStatus(bookingId, newStatus) {
        try {
            await ApiService.updateBooking(bookingId, { status: newStatus });
            this.loadData();
            this.showNotification(`Đã cập nhật trạng thái đơn #${bookingId} thành "${this.getStatusText(newStatus)}"`, 'success');
        } catch (error) {
            console.error('Failed to update booking status:', error);
            const errorMessage = ErrorHandler.handleAPIError(error, 'status update');
            this.showNotification(errorMessage, 'error');
        }
    }

    openNoteModal(bookingId) {
        const booking = this.bookings.find(b => b.id === bookingId);
        
        if (booking) {
            this.currentEditingNote = bookingId;
            document.getElementById('note-content').value = booking.managerNote || '';
            document.getElementById('note-modal').classList.remove('hidden');
        } else {
            this.showNotification('Không tìm thấy đơn hàng', 'error');
        }
    }

    closeNoteModal() {
        this.currentEditingNote = null;
        document.getElementById('note-modal').classList.add('hidden');
        document.getElementById('note-content').value = '';
    }

    async saveNote() {
        if (!this.currentEditingNote) return;

        const note = document.getElementById('note-content').value;
        try {
            await ApiService.updateBooking(this.currentEditingNote, { managerNote: note });
            this.closeNoteModal();
            this.loadData();
            this.showNotification('Đã lưu ghi chú thành công', 'success');
        } catch (error) {
            console.error('Failed to save note:', error);
            const errorMessage = ErrorHandler.handleAPIError(error, 'note save');
            this.showNotification(errorMessage, 'error');
        }
    }

    showSystemLogs() {
        const logsTbody = document.getElementById('logs-tbody');
        logsTbody.innerHTML = '';

        if (this.systemLogs.length === 0) {
            logsTbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 2rem;">Chưa có nhật ký hệ thống</td></tr>';
        } else {
            this.systemLogs.slice(0, 50).forEach(log => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${new Date(log.timestamp).toLocaleString('vi-VN')}</td>
                    <td>${log.action}</td>
                    <td>${log.userId}</td>
                    <td>${log.details}</td>
                `;
                logsTbody.appendChild(row);
            });
        }

        document.getElementById('logs-modal').classList.remove('hidden');
    }

    closeLogsModal() {
        document.getElementById('logs-modal').classList.add('hidden');
    }

    exportReport() {
        let csv = 'ID,Tên khách hàng,SĐT,Email,Xe,Biển số,Loại nhiên liệu,Thời gian bắt đầu,Thời gian kết thúc,Thời lượng (giờ),Trạng thái,Tổng tiền,Ghi chú\n';
        
        this.bookings.forEach(booking => {
            const row = [
                booking.id,
                `"${booking.customerName}"`,
                booking.customerPhone,
                booking.customerEmail,
                `"${booking.vehicleModel}"`,
                booking.vehicleLicense,
                this.getFuelType(booking.vehicleModel),
                new Date(booking.startTime).toLocaleDateString('vi-VN'),
                new Date(booking.endTime).toLocaleDateString('vi-VN'),
                booking.durationHours,
                this.getStatusText(booking.status),
                booking.totalPrice,
                `"${(booking.managerNote || '').replace(/"/g, '""')}"`
            ];
            csv += row.join(',') + '\n';
        });

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `bao_cao_don_dat_xe_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        this.showNotification('Đã xuất báo cáo thành công', 'success');
    }

    getFuelType(vehicleModel) {
        if (!vehicleModel) return 'Không xác định';
        if (vehicleModel.includes('Hybrid')) return 'Hybrid';
        if (vehicleModel.includes('Điện') || vehicleModel.includes('VF e34')) return 'Điện';
        if (vehicleModel.includes('Dầu')) return 'Dầu';
        return 'Xăng';
    }

    formatCurrency(amount) {
        return new Intl.NumberFormat('vi-VN', {
            style: 'currency',
            currency: 'VND',
            minimumFractionDigits: 0
        }).format(amount);
    }

    showNotification(message, type = 'success') {
        Utils.showAlert(message, type);
    }
}

// Initialize admin app
const adminApp = new AdminApp();
// Manager.js - Alternative version for manager role
// This file can be used as a backup or alternative to admin.js

class ManagerApp {
    constructor() {
        this.bookings = [];
        this.stats = {};
        this.currentEditingNote = null;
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

        // Note modal
        document.getElementById('close-note-modal').addEventListener('click', () => {
            this.closeNoteModal();
        });

        document.getElementById('save-note').addEventListener('click', () => {
            this.saveNote();
        });

        // Close modal when clicking outside
        document.getElementById('note-modal').addEventListener('click', (e) => {
            if (e.target === document.getElementById('note-modal')) {
                this.closeNoteModal();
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
            const [bookings, stats] = await Promise.all([
                ApiService.getBookings(),
                ApiService.getStats()
            ]);

            this.bookings = bookings;
            this.stats = stats;

            this.updateStats();
            this.renderBookings();
            this.showNotification('Đã tải dữ liệu mới nhất');
        } catch (error) {
            console.error('Failed to load data:', error);
            this.showNotification('Lỗi khi tải dữ liệu', false);
        }
    }

    updateStats() {
        document.getElementById('total-bookings').textContent = this.stats.total;
        document.getElementById('pending-bookings').textContent = this.stats.pending;
        document.getElementById('confirmed-bookings').textContent = this.stats.confirmed;
        document.getElementById('completed-bookings').textContent = this.stats.completed;
        document.getElementById('total-revenue').textContent = this.stats.totalRevenue.toLocaleString() + ' VNĐ';
    }

    renderBookings() {
        const tbody = document.getElementById('bookings-tbody');
        const noBookings = document.getElementById('no-bookings');
        
        tbody.innerHTML = '';

        if (this.bookings.length === 0) {
            noBookings.classList.remove('hidden');
            return;
        }

        noBookings.classList.add('hidden');

        this.bookings.forEach(booking => {
            const row = document.createElement('tr');
            
            const startDate = new Date(booking.startTime).toLocaleDateString('vi-VN');
            const endDate = new Date(booking.endTime).toLocaleDateString('vi-VN');
            const createdAt = new Date(booking.createdAt).toLocaleDateString('vi-VN');

            row.innerHTML = `
                <td>#${booking.id}</td>
                <td>
                    <strong>${booking.customerName}</strong><br>
                    <small>Ngày sinh: ${new Date(booking.customerBirthday).toLocaleDateString('vi-VN')}</small><br>
                    <small>CCCD: ${booking.customerCCCD}</small>
                </td>
                <td>
                    📞 ${booking.customerPhone}<br>
                    📧 ${booking.customerEmail}
                </td>
                <td>
                    <strong>${booking.vehicleLicense}</strong><br>
                    ${booking.vehicleModel}<br>
                    <small>Thời lượng: ${booking.duration}</small><br>
                    <small>💰 ${booking.totalPrice.toLocaleString()} VNĐ</small>
                </td>
                <td>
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
                    <button class="btn-secondary" onclick="managerApp.openNoteModal(${booking.id})" style="margin-top: 5px; padding: 5px 10px; font-size: 12px;">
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
            this.showNotification(`Đã cập nhật trạng thái đơn #${bookingId} thành "${this.getStatusText(newStatus)}"`);
        } catch (error) {
            console.error('Failed to update booking status:', error);
            this.showNotification('Có lỗi xảy ra khi cập nhật', false);
        }
    }

    openNoteModal(bookingId) {
        const booking = this.bookings.find(b => b.id === bookingId);
        
        if (booking) {
            this.currentEditingNote = bookingId;
            document.getElementById('note-content').value = booking.managerNote || '';
            document.getElementById('note-modal').classList.remove('hidden');
        } else {
            this.showNotification('Không tìm thấy đơn hàng', false);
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
            this.showNotification('Đã lưu ghi chú thành công');
        } catch (error) {
            console.error('Failed to save note:', error);
            this.showNotification('Có lỗi xảy ra khi lưu ghi chú', false);
        }
    }

    exportReport() {
        let csv = 'ID,Tên khách hàng,SĐT,Email,Xe,Biển số,Thời gian bắt đầu,Thời gian kết thúc,Trạng thái,Tổng tiền,Ghi chú\n';
        
        this.bookings.forEach(booking => {
            const row = [
                booking.id,
                `"${booking.customerName}"`,
                booking.customerPhone,
                booking.customerEmail,
                `"${booking.vehicleModel}"`,
                booking.vehicleLicense,
                new Date(booking.startTime).toLocaleDateString('vi-VN'),
                new Date(booking.endTime).toLocaleDateString('vi-VN'),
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
        
        this.showNotification('Đã xuất báo cáo thành công');
    }

    showNotification(message, isSuccess = true) {
        const notification = document.createElement('div');
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${isSuccess ? 'var(--success-color)' : 'var(--error-color)'};
            color: white;
            padding: 15px 20px;
            border-radius: 8px;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            z-index: 1000;
            font-weight: 500;
        `;
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.remove();
        }, 3000);
    }
}

// Initialize manager app
const managerApp = new ManagerApp();
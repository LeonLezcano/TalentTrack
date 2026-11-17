/**
 * TalentTrack Main Application Controller (Hardened, Accessible & Zero Façade Standard)
 * Implements real login screens, document viewers, WhatsApp dispatching,
 * accessible modals, light/dark theme persistence, and closed-by-default navigation guard.
 */

import { store } from './state/store.js';
import { Sanitizer } from './utils/sanitizer.js';
import { AuthService } from './utils/authService.js';
import { ExpirationEngine, CREDENTIAL_TYPES } from './modules/compliance/expirationEngine.js';
import { AlertDispatcher } from './modules/compliance/alertDispatcher.js';
import { SkillsEngine, STANDARD_SKILLS, SKILL_LEVELS } from './modules/skills/skillsEngine.js';
import { TrainingEngine, TRAINING_CATEGORIES } from './modules/training/trainingEngine.js';
import { EppEngine } from './modules/epp/eppEngine.js';
import { DigitalSignaturePad } from './utils/signature.js';
import { Exporter } from './modules/reports/exporter.js';
import { Notifier } from './utils/notifier.js';
import { ImageUploadService } from './utils/imageUploadService.js';
import { LeaveEngine, LEAVE_TYPES, LEAVE_STATUS } from './modules/leaves/leaveEngine.js';
import { LsdExporter } from './modules/payroll/lsdExporter.js';
import { ICONS } from './utils/icons.js';

const WHATSAPP_ICON_SVG = `<svg class="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>`;
const DOSSIER_ICON_SVG = `<svg class="w-4 h-4 shrink-0 fill-none stroke-current" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2"/></svg>`;

const THEME_STORAGE_KEY = 'talenttrack_theme';

class AppController {
  constructor() {
    this.currentTab = 'dashboard';
    this.activeModal = null;
    this.signaturePadInstance = null;
    this.selectedEmployeeForModal = null;
    this.selectedCourseForSignature = null;
    this.selectedParticipantForSignature = null;
    this.isSigningInstructor = false;
    this.isSidebarCollapsed = typeof localStorage !== 'undefined' && localStorage.getItem('talenttrack_sidebar_collapsed') === 'true';
    this.isMobileDrawerOpen = false;
    this.lastFocusedElement = null;
    this.theme = (typeof localStorage !== 'undefined' && localStorage.getItem(THEME_STORAGE_KEY) === 'dark') ? 'dark' : 'light';
  }

  init() {
    this.applyTheme();
    store.init();
    store.subscribe(() => this.render());
    Notifier.initScreenWakeLock();

    this.bindGlobalEvents();
    this.render();
  }

  applyTheme() {
    if (typeof document === 'undefined') return;
    const htmlEl = document.documentElement;
    if (this.theme === 'dark') {
      htmlEl.classList.add('dark');
    } else {
      htmlEl.classList.remove('dark');
    }
    this.updateThemeToggleButtons();
  }

  toggleTheme() {
    this.theme = this.theme === 'dark' ? 'light' : 'dark';
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(THEME_STORAGE_KEY, this.theme);
    }
    this.applyTheme();
  }

  updateThemeToggleButtons() {
    if (typeof document === 'undefined') return;
    const isDark = this.theme === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      btn.setAttribute('title', isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
      btn.setAttribute('aria-label', isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
      Sanitizer.renderTemplate(btn, isDark ? ICONS.sun : ICONS.moon);
    });
  }

  updatePrintTimestamp() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('print-date-value');
    if (el) {
      el.textContent = new Date().toLocaleDateString('es-AR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    }
  }

  bindGlobalEvents() {
    document.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;

      const action = target.getAttribute('data-action');
      const id = target.getAttribute('data-id');

      this.handleAction(action, id, target);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.activeModal) {
          e.preventDefault();
          this.closeModal();
        } else if (this.isMobileDrawerOpen) {
          e.preventDefault();
          this.closeMobileDrawer();
        }
      }
    });

    window.addEventListener('beforeprint', () => {
      this.updatePrintTimestamp();
    });

    const backdrop = document.getElementById('sidebar-backdrop');
    if (backdrop) {
      backdrop.addEventListener('click', () => {
        this.closeMobileDrawer();
      });
    }
  }

  handleAction(action, id, target) {
    switch (action) {
      case 'switch-tab':
        this.currentTab = id;
        this.closeMobileDrawer();
        this.render();
        break;

      case 'toggle-theme':
        this.toggleTheme();
        break;

      case 'toggle-sidebar':
        this.toggleSidebar();
        break;

      case 'toggle-mobile-drawer':
        this.toggleMobileDrawer();
        break;

      case 'close-mobile-drawer':
        this.closeMobileDrawer();
        break;

      case 'logout':
        store.logout();
        Notifier.showToast('Sesión cerrada correctamente', 'info');
        break;

      case 'open-modal-new-employee':
        this.openModal('modal-employee', { isEdit: false });
        break;

      case 'open-modal-edit-employee': {
        const empToEdit = store.getEmployeeById(id);
        if (empToEdit) this.openModal('modal-employee', { isEdit: true, employee: empToEdit });
        break;
      }

      case 'delete-employee':
        this.openConfirmModal({
          title: 'Dar de baja colaborador',
          message: '¿Confirma que desea dar de baja a este colaborador del listado activo?',
          confirmLabel: 'Confirmar Baja',
          confirmTone: 'danger',
          onConfirm: () => {
            store.deleteEmployee(id);
            Notifier.showToast('Colaborador dado de baja correctamente', 'warning');
          }
        });
        break;

      case 'open-modal-add-skill':
        this.selectedEmployeeForModal = id;
        this.openModal('modal-add-skill');
        break;

      case 'open-modal-add-cred':
        this.selectedEmployeeForModal = id;
        this.openModal('modal-add-cred');
        break;

      case 'view-document': {
        let docUrl = target.getAttribute('data-doc-url');
        const empIdForDoc = target.getAttribute('data-emp-id');
        const credIdForDoc = target.getAttribute('data-cred-id');
        let docTitle = target.getAttribute('data-doc-title') || 'Documento / Carnet';

        if (!docUrl && empIdForDoc && credIdForDoc) {
          const empObj = store.getEmployeeById(empIdForDoc);
          const credObj = (empObj?.credentials || []).find(cr => cr.id === credIdForDoc);
          if (credObj) {
            docUrl = credObj.attachment;
            docTitle = credObj.customLabel || credObj.type;
          }
        }
        if (docUrl) {
          this.openDocumentModal(docUrl, docTitle);
        } else {
          Notifier.showToast('No se encontró el archivo del comprobante', 'warning');
        }
        break;
      }

      case 'send-whatsapp-alert': {
        const empId = target.getAttribute('data-emp-id');
        const credId = target.getAttribute('data-cred-id');
        this.dispatchWhatsApp(empId, credId);
        break;
      }

      case 'open-modal-new-course':
        this.openModal('modal-new-course');
        break;

      case 'open-modal-new-epp':
        this.openModal('modal-new-epp');
        break;

      case 'export-srt299-csv': {
        const eppDels = store.getEppDeliveries();
        const currentComp = store.getCurrentCompany();
        Exporter.exportSrt299Planilla(eppDels, currentComp);
        Notifier.showToast('Planilla Oficial SRT 299/11 descargada en CSV', 'success');
        break;
      }

      case 'delete-epp-delivery':
        this.openConfirmModal({
          title: 'Anular entrega de EPP',
          message: '¿Confirma que desea anular este registro de entrega de EPP?',
          confirmLabel: 'Anular Registro',
          confirmTone: 'danger',
          onConfirm: () => {
            store.deleteEppDelivery(id);
            Notifier.showToast('Registro de entrega de EPP eliminado', 'warning');
          }
        });
        break;

      case 'open-modal-request-leave':
        this.openModal('modal-request-leave');
        break;

      case 'approve-leave':
        store.reviewLeave(id, 'APPROVED');
        Notifier.showToast('Licencia aprobada y computada en el saldo', 'success');
        break;

      case 'reject-leave':
        this.openRejectLeaveModal(id);
        break;

      case 'delete-leave':
        this.openConfirmModal({
          title: 'Cancelar solicitud de licencia',
          message: '¿Confirma que desea cancelar y eliminar esta solicitud de licencia?',
          confirmLabel: 'Eliminar Solicitud',
          confirmTone: 'danger',
          onConfirm: () => {
            store.deleteLeave(id);
            Notifier.showToast('Solicitud de licencia cancelada', 'info');
          }
        });
        break;

      case 'open-modal-new-payroll':
        this.openModal('modal-new-payroll');
        break;

      case 'open-modal-cct-config':
        this.openModal('modal-cct-config');
        break;

      case 'open-modal-view-payslip':
        this.openModal('modal-view-payslip', id);
        break;

      case 'export-lsd-txt': {
        const payrollRun = store.getPayrollById(id) || store.getPayrolls()[0];
        if (!payrollRun) {
          Notifier.showToast('No hay liquidaciones disponibles para exportar', 'warning');
          break;
        }
        LsdExporter.downloadLsdFile(store.getCurrentCompany(), payrollRun);
        Notifier.showToast('Archivo TXT de Libro de Sueldos Digital (LSD ARCA) generado', 'success');
        break;
      }

      case 'dispatch-payslip-wa': {
        const psTarget = store.getPayslipById(id);
        if (!psTarget) break;
        const empForWa = store.getEmployeeById(psTarget.employeeId);
        if (empForWa?.phone) {
          const rawPhone = empForWa.phone.replace(/\D/g, '');
          const waPhone = rawPhone.startsWith('54') ? rawPhone : (rawPhone.startsWith('9') ? `54${rawPhone}` : `549${rawPhone}`);
          const msg = encodeURIComponent(`Hola ${empForWa.firstName}, tu recibo de sueldo digital de ${psTarget.periodStr} por un neto de $${psTarget.totalNeto.toLocaleString('es-AR')} ya está disponible en tu portal para visualización y firma de conformidad (Res. MTEySS 346/2019).`);
          window.open(`https://wa.me/${waPhone}?text=${msg}`, '_blank', 'noopener,noreferrer');
        } else {
          Notifier.showToast('El colaborador no posee teléfono para WhatsApp registrado', 'warning');
        }
        break;
      }

      case 'delete-payroll':
        this.openConfirmModal({
          title: 'Eliminar lote de liquidación',
          message: '¿Confirma que desea eliminar este lote de liquidación y sus recibos asociados?',
          confirmLabel: 'Eliminar Lote',
          confirmTone: 'danger',
          onConfirm: () => {
            store.deletePayroll(id);
            Notifier.showToast('Lote de liquidación eliminado', 'info');
          }
        });
        break;

      case 'open-modal-sign-course': {
        const courseId = target.getAttribute('data-course-id');
        const participantId = target.getAttribute('data-participant-id');
        const isInstructor = target.getAttribute('data-is-instructor') === 'true';
        this.openSignatureModal(courseId, participantId, isInstructor);
        break;
      }

      case 'complete-course':
        store.completeCourse(id);
        Notifier.showToast('Capacitación finalizada y constancias registradas en legajo', 'success');
        break;

      case 'export-employees-csv':
        Exporter.exportEmployees(store.getEmployees());
        Notifier.showToast('Archivo CSV de empleados descargado', 'success');
        break;

      case 'export-audit-csv': {
        const alerts = ExpirationEngine.scanAlerts(store.getEmployees());
        Exporter.exportComplianceAudit(alerts);
        Notifier.showToast('Informe de auditoría de vencimientos exportado', 'success');
        break;
      }

      case 'export-course-csv': {
        const course = store.getCourseById(id);
        if (course) {
          Exporter.exportCourseAttendance(course);
          Notifier.showToast('Acta de asistencia exportada en CSV', 'success');
        }
        break;
      }

      case 'print-window':
        this.updatePrintTimestamp();
        window.print();
        break;

      case 'purge-demo':
        this.openConfirmModal({
          title: 'Purgar base de datos local',
          message: 'Esta acción eliminará todos los registros almacenados localmente y dejará la base limpia sin volver a sembrar datos de demostración.',
          confirmLabel: 'Purgar Base',
          confirmTone: 'danger',
          onConfirm: () => {
            store.purgeAllData();
            Notifier.showToast('Datos purgados con éxito', 'warning');
          }
        });
        break;

      case 'restore-demo':
        store.restoreDemoData();
        Notifier.showToast('Datos de demostración restaurados', 'success');
        break;

      case 'close-modal':
        this.closeModal();
        break;

      case 'clear-signature':
        if (this.signaturePadInstance) this.signaturePadInstance.clear();
        break;

      case 'save-signature':
        this.saveSignature();
        break;

      default:
        break;
    }
  }

  dispatchWhatsApp(empId, credId) {
    const emp = store.getEmployeeById(empId);
    if (!emp) return;
    const cred = (emp.credentials || []).find(c => c.id === credId);
    let label = cred ? (cred.customLabel || cred.type) : null;
    let expDate = cred ? cred.expirationDate : null;

    if (!cred) {
      const eppDel = store.getEppDeliveries().find(d => d.id === credId);
      if (eppDel) {
        label = `Recambio EPP: ${eppDel.eppName}`;
        expDate = eppDel.expirationDate;
      }
    }

    if (!expDate) return;

    const evalRes = ExpirationEngine.evaluateDate(expDate);
    const alertObj = {
      credentialLabel: label || 'Habilitación / EPP',
      formattedDate: evalRes.formattedDate,
      daysRemaining: evalRes.daysRemaining
    };

    const compName = store.getCurrentCompany()?.name || 'Recursos Humanos';
    const waUrl = AlertDispatcher.generateWhatsAppAlertUrl(emp, alertObj, compName);

    if (waUrl) {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
      Notifier.showToast(`Mensaje de alerta preparado para ${emp.firstName}`, 'success');
    } else {
      Notifier.showToast('El colaborador no cuenta con número de teléfono registrado.', 'warning');
    }
  }

  prepareModalOpen(modalId) {
    this.lastFocusedElement = document.activeElement;
    this.activeModal = modalId;
    const container = document.getElementById('modal-container');
    if (container) {
      container.classList.remove('hidden');
    }
    return container;
  }

  focusModal(container) {
    if (!container) return;
    const focusTarget = container.querySelector('input:not([type="hidden"]), select, textarea, button:not([data-action="close-modal"])') ||
      container.querySelector('button[data-action="close-modal"]');
    if (focusTarget && typeof focusTarget.focus === 'function') {
      focusTarget.focus();
    }
  }

  openConfirmModal({ title, message, confirmLabel = 'Confirmar', confirmTone = 'primary', onConfirm }) {
    const container = this.prepareModalOpen('modal-confirm');
    if (!container) return;

    const btnClass = confirmTone === 'danger'
      ? 'bg-red-700 hover:bg-red-800 text-white'
      : 'bg-blue-700 hover:bg-blue-800 text-white';

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <h2 id="confirm-modal-title" class="font-bold text-base">${Sanitizer.escapeHTML(title)}</h2>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar diálogo">
              ${ICONS.x}
            </button>
          </div>
          <div class="p-5 space-y-4">
            <p class="text-sm text-slate-700">${Sanitizer.escapeHTML(message)}</p>
            <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">
                Cancelar
              </button>
              <button type="button" id="btn-confirm-dialog-accept" class="touch-target px-4 py-2 text-sm font-semibold rounded-lg ${btnClass}">
                ${Sanitizer.escapeHTML(confirmLabel)}
              </button>
            </div>
          </div>
        </div>
      </div>
    `);

    const acceptBtn = document.getElementById('btn-confirm-dialog-accept');
    if (acceptBtn) {
      acceptBtn.addEventListener('click', () => {
        this.closeModal();
        if (typeof onConfirm === 'function') onConfirm();
      });
    }
    this.focusModal(container);
  }

  openRejectLeaveModal(leaveId) {
    const container = this.prepareModalOpen('modal-reject-leave');
    if (!container) return;

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="reject-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <h2 id="reject-modal-title" class="font-bold text-base">Rechazar Solicitud de Licencia</h2>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar diálogo">
              ${ICONS.x}
            </button>
          </div>
          <form id="reject-leave-form" class="p-5 space-y-4">
            <div>
              <label for="reject-reason-input" class="block text-xs font-semibold text-slate-700 mb-1">Motivo del rechazo *</label>
              <textarea id="reject-reason-input" name="reason" rows="3" required placeholder="Indique el motivo operativo o documental del rechazo..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"></textarea>
            </div>
            <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">
                Cancelar
              </button>
              <button type="submit" class="touch-target px-4 py-2 text-sm bg-red-700 hover:bg-red-800 text-white font-semibold rounded-lg">
                Confirmar Rechazo
              </button>
            </div>
          </form>
        </div>
      </div>
    `);

    const form = document.getElementById('reject-leave-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const reason = document.getElementById('reject-reason-input')?.value?.trim() || 'No autorizada';
        store.reviewLeave(leaveId, 'REJECTED', reason);
        Notifier.showToast('Licencia rechazada', 'warning');
        this.closeModal();
      });
    }
    this.focusModal(container);
  }

  openCctSalaryModal(cctId, catId, currentSalary, catLabel) {
    const container = this.prepareModalOpen('modal-cct-salary');
    if (!container) return;

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="cct-salary-title">
        <div class="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <div>
              <h2 id="cct-salary-title" class="font-bold text-base">Ajustar Escala Paritaria</h2>
              <p class="text-xs text-slate-200">${Sanitizer.escapeHTML(catLabel || catId)}</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar diálogo">
              ${ICONS.x}
            </button>
          </div>
          <form id="cct-salary-form" class="p-5 space-y-4">
            <div id="cct-salary-error" role="alert" class="hidden p-2.5 rounded-lg bg-red-100 text-red-900 border border-red-300 text-xs font-medium"></div>
            <div>
              <label for="cct-salary-input" class="block text-xs font-semibold text-slate-700 mb-1">Nuevo Básico Mensual ($) *</label>
              <input id="cct-salary-input" name="salary" type="number" min="1" step="100" required value="${Sanitizer.escapeHTML(String(currentSalary || ''))}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums">
            </div>
            <div class="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200">
              <button type="button" id="btn-cancel-cct-salary" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">
                Volver
              </button>
              <button type="submit" class="touch-target px-4 py-2 text-sm bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg">
                Guardar Escala
              </button>
            </div>
          </form>
        </div>
      </div>
    `);

    const cancelBtn = document.getElementById('btn-cancel-cct-salary');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        this.openModal('modal-cct-config');
      });
    }

    const form = document.getElementById('cct-salary-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const raw = document.getElementById('cct-salary-input')?.value;
        const val = Number(raw);
        if (!raw || isNaN(val) || val <= 0) {
          const errEl = document.getElementById('cct-salary-error');
          if (errEl) {
            errEl.textContent = 'Ingrese un importe numérico mayor a cero.';
            errEl.classList.remove('hidden');
          }
          return;
        }
        store.updateCctCategory(cctId, catId, val);
        Notifier.showToast('Escala paritaria actualizada correctamente', 'success');
        this.openModal('modal-cct-config');
      });
    }
    this.focusModal(container);
  }

  openDocumentModal(docUrl, title) {
    const container = this.prepareModalOpen('modal-document');
    if (!container || !docUrl) return;

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/75 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="doc-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-2xl w-full overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <h2 id="doc-modal-title" class="font-bold text-base flex items-center gap-2">
              ${ICONS.fileText}
              <span>${Sanitizer.escapeHTML(title)}</span>
            </h2>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar visor de documento">
              ${ICONS.x}
            </button>
          </div>
          <div class="p-6 flex flex-col items-center justify-center bg-slate-50 min-h-[300px]">
            ${docUrl.startsWith('data:image/') || docUrl.endsWith('.png') || docUrl.endsWith('.jpg') ? `
              <img src="${Sanitizer.sanitizeURL(docUrl)}" alt="${Sanitizer.escapeHTML(title)}" class="max-h-[450px] max-w-full rounded-lg border border-slate-300 object-contain">
            ` : `
              <embed src="${Sanitizer.sanitizeURL(docUrl)}" type="application/pdf" class="w-full h-[450px] rounded-lg border border-slate-300">
            `}
          </div>
          <div class="p-4 bg-slate-100 border-t border-slate-200 flex flex-wrap justify-between items-center gap-2 text-xs text-slate-700">
            <span>Comprobante respaldatorio archivado en legajo</span>
            <button type="button" data-action="close-modal" class="touch-target px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg">Cerrar Visor</button>
          </div>
        </div>
      </div>
    `);
    this.focusModal(container);
  }

  // --- Modal Rendering & Controls ---
  openModal(modalId, context = {}) {
    const container = this.prepareModalOpen(modalId);
    if (!container) return;

    if (modalId === 'modal-employee') {
      this.renderEmployeeModal(container, context);
    } else if (modalId === 'modal-add-skill') {
      this.renderAddSkillModal(container);
    } else if (modalId === 'modal-add-cred') {
      this.renderAddCredModal(container);
    } else if (modalId === 'modal-new-course') {
      this.renderNewCourseModal(container);
    } else if (modalId === 'modal-new-epp') {
      this.renderNewEppDeliveryModal(container);
    } else if (modalId === 'modal-request-leave') {
      this.renderRequestLeaveModal(container);
    } else if (modalId === 'modal-new-payroll') {
      this.renderNewPayrollRunModal(container);
    } else if (modalId === 'modal-cct-config') {
      this.renderCctConfigModal(container);
    } else if (modalId === 'modal-view-payslip') {
      this.renderViewPayslipModal(container, context);
    }
    this.focusModal(container);
  }

  closeModal() {
    this.activeModal = null;
    this.signaturePadInstance = null;
    const container = document.getElementById('modal-container');
    if (container) {
      container.classList.add('hidden');
      Sanitizer.safeClear(container);
    }
    if (this.lastFocusedElement && typeof this.lastFocusedElement.focus === 'function' && document.contains(this.lastFocusedElement)) {
      this.lastFocusedElement.focus();
    }
    this.lastFocusedElement = null;
  }

  openSignatureModal(courseId, participantId, isInstructor) {
    this.selectedCourseForSignature = courseId;
    this.selectedParticipantForSignature = participantId;
    this.isSigningInstructor = isInstructor;

    const course = store.getCourseById(courseId);
    const session = store.getSession();
    const isAdmin = session?.role === 'HR_ADMIN';

    let title = 'Firma Electrónica de Asistencia (Ley 25.506)';
    let subtitle = '';

    if (isInstructor) {
      title = 'Firma Electrónica del Instructor / Capacitador';
      subtitle = `Curso: ${course?.title || ''}`;
    } else {
      const participant = (course?.participants || []).find(p => p.employeeId === participantId);
      subtitle = `Participante: ${participant?.employeeName || 'Colaborador'} | Curso: ${course?.title || ''}`;
    }

    const container = this.prepareModalOpen('modal-signature');
    if (!container) return;

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="sig-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-lg w-full overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <div>
              <h2 id="sig-modal-title" class="font-bold text-base">${Sanitizer.escapeHTML(title)}</h2>
              <p class="text-xs text-slate-200">${Sanitizer.escapeHTML(subtitle)}</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar ventana de firma">
              ${ICONS.x}
            </button>
          </div>
          <div class="p-5 space-y-4">
            <div id="sig-modal-error" role="alert" class="hidden p-2.5 rounded-lg bg-red-100 text-red-900 border border-red-300 text-xs font-medium"></div>
            <p class="text-xs text-slate-700">
              Dibuje su firma en el recuadro. Al confirmar, el sistema vinculará el trazo con marca de tiempo UTC, identificador de navegador y hash criptográfico SHA-256.
            </p>
            ${(!isInstructor && isAdmin) ? `
              <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label for="sig-passed-checkbox" class="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer min-h-[44px]">
                  <input type="checkbox" id="sig-passed-checkbox" class="w-4 h-4 rounded text-blue-700">
                  <span>Evaluación aprobada</span>
                </label>
                <div>
                  <label for="sig-score-input" class="block text-xs font-semibold text-slate-700 mb-1">Calificación (1-10, opcional)</label>
                  <input type="number" id="sig-score-input" min="1" max="10" step="0.5" placeholder="Sin calificar" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                </div>
              </div>
            ` : ''}
            <div class="border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 overflow-hidden">
              <canvas id="signature-canvas" width="460" height="200" aria-label="Área de firma táctil" class="signature-canvas w-full h-[200px]"></canvas>
            </div>
            <div class="flex flex-wrap justify-between items-center gap-2 pt-2">
              <button type="button" data-action="clear-signature" class="touch-target px-3 py-2 text-xs text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-300 font-medium inline-flex items-center gap-1.5">
                ${ICONS.refresh}
                <span>Limpiar Trazo</span>
              </button>
              <div class="flex gap-2">
                <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">
                  Cancelar
                </button>
                <button type="button" data-action="save-signature" class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg">
                  Confirmar y Sellar Acta
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `);

    const canvas = document.getElementById('signature-canvas');
    if (canvas) {
      this.signaturePadInstance = new DigitalSignaturePad(canvas, { strokeColor: '#1e3a8a', lineWidth: 3 });
    }
    this.focusModal(container);
  }

  async saveSignature() {
    if (!this.signaturePadInstance || this.signaturePadInstance.isEmpty()) {
      const errEl = document.getElementById('sig-modal-error');
      if (errEl) {
        errEl.textContent = 'Por favor dibuje su firma antes de confirmar.';
        errEl.classList.remove('hidden');
      }
      Notifier.showToast('Por favor dibuje su firma antes de confirmar.', 'warning');
      return;
    }

    const dataUrl = this.signaturePadInstance.toDataURL();
    const timestamp = new Date().toISOString();
    const hash = await DigitalSignaturePad.computeForensicHash(
      dataUrl,
      this.isSigningInstructor ? 'INSTRUCTOR' : this.selectedParticipantForSignature,
      timestamp
    );

    if (this.isSigningInstructor) {
      store.signInstructor(this.selectedCourseForSignature, {
        signature: dataUrl,
        signatureHash: hash
      });
      Notifier.showToast('Firma del instructor sellada en acta con hash SHA-256', 'success');
    } else {
      const passedEl = document.getElementById('sig-passed-checkbox');
      const scoreEl = document.getElementById('sig-score-input');
      const hasScore = scoreEl && scoreEl.value !== '';
      const scoreVal = hasScore ? Number(scoreEl.value) : null;
      const passedVal = passedEl ? passedEl.checked : false;

      store.signParticipant(this.selectedCourseForSignature, this.selectedParticipantForSignature, {
        signature: dataUrl,
        signatureHash: hash,
        passed: passedVal,
        score: scoreVal
      });
      Notifier.showToast('Asistencia y firma del colaborador registradas', 'success');
    }

    this.closeModal();
  }

  renderEmployeeModal(container, context) {
    const isEdit = context.isEdit || false;
    const emp = context.employee || {};

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="emp-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <h2 id="emp-modal-title" class="font-bold text-lg">${isEdit ? 'Editar Legajo de Colaborador' : 'Alta de Nuevo Colaborador'}</h2>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar formulario de colaborador">
              ${ICONS.x}
            </button>
          </div>
          <form id="employee-form" class="p-5 overflow-y-auto space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="emp-first-name" class="block text-xs font-semibold text-slate-700 mb-1">Nombre *</label>
                <input id="emp-first-name" type="text" name="firstName" required value="${Sanitizer.escapeHTML(emp.firstName || '')}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="emp-last-name" class="block text-xs font-semibold text-slate-700 mb-1">Apellido *</label>
                <input id="emp-last-name" type="text" name="lastName" required value="${Sanitizer.escapeHTML(emp.lastName || '')}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="emp-dni" class="block text-xs font-semibold text-slate-700 mb-1">DNI / CUIL *</label>
                <input id="emp-dni" type="text" name="dni" required value="${Sanitizer.escapeHTML(emp.dni || '')}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="emp-role" class="block text-xs font-semibold text-slate-700 mb-1">Puesto de Trabajo *</label>
                <input id="emp-role" type="text" name="role" required placeholder="Ej: Chofer de Reparto / Operaria de Planta" value="${Sanitizer.escapeHTML(emp.role || '')}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="emp-department" class="block text-xs font-semibold text-slate-700 mb-1">Departamento / Área</label>
                <input id="emp-department" type="text" name="department" placeholder="Ej: Logística / Producción" value="${Sanitizer.escapeHTML(emp.department || '')}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="emp-hire-date" class="block text-xs font-semibold text-slate-700 mb-1">Fecha de Ingreso</label>
                <input id="emp-hire-date" type="date" name="hireDate" value="${Sanitizer.escapeHTML(emp.hireDate || new Date().toISOString().split('T')[0])}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="emp-email" class="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input id="emp-email" type="email" name="email" value="${Sanitizer.escapeHTML(emp.email || '')}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="emp-phone" class="block text-xs font-semibold text-slate-700 mb-1">Teléfono (WhatsApp)</label>
                <input id="emp-phone" type="tel" name="phone" placeholder="+54 9 11 ..." value="${Sanitizer.escapeHTML(emp.phone || '')}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>

            <div class="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">
                Cancelar
              </button>
              <button type="submit" class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg">
                ${isEdit ? 'Guardar Cambios' : 'Crear Colaborador'}
              </button>
            </div>
          </form>
        </div>
      </div>
    `);

    const form = document.getElementById('employee-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(form);
        const data = {
          firstName: formData.get('firstName')?.trim(),
          lastName: formData.get('lastName')?.trim(),
          dni: formData.get('dni')?.trim(),
          role: formData.get('role')?.trim(),
          department: formData.get('department')?.trim(),
          hireDate: formData.get('hireDate'),
          email: formData.get('email')?.trim(),
          phone: formData.get('phone')?.trim()
        };

        if (isEdit && emp.id) {
          store.updateEmployee(emp.id, data);
          Notifier.showToast('Legajo actualizado con éxito', 'success');
        } else {
          store.addEmployee(data);
          Notifier.showToast('Nuevo colaborador incorporado al sistema', 'success');
        }
        this.closeModal();
      });
    }
  }

  renderAddSkillModal(container) {
    const emp = store.getEmployeeById(this.selectedEmployeeForModal);
    const empName = emp ? `${emp.firstName} ${emp.lastName}` : 'Colaborador';

    const skillOptions = STANDARD_SKILLS.map(s =>
      `<option value="${Sanitizer.escapeHTML(s.name)}">${Sanitizer.escapeHTML(s.name)} (${Sanitizer.escapeHTML(s.category)})</option>`
    ).join('');

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="skill-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <div>
              <h2 id="skill-modal-title" class="font-bold text-base">Asignar Habilidad / Competencia</h2>
              <p class="text-xs text-slate-200">${Sanitizer.escapeHTML(empName)}</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar formulario de habilidad">
              ${ICONS.x}
            </button>
          </div>
          <form id="skill-form" class="p-5 space-y-4">
            <div>
              <label for="skill-source-select" class="block text-xs font-semibold text-slate-700 mb-1">Origen de la Habilidad *</label>
              <select id="skill-source-select" name="source" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                <option value="PREVIOUS_EXPERIENCE">Experiencia Previa Oculta (Otros trabajos u oficios)</option>
                <option value="CURRENT_ROLE">Puesto Actual de Trabajo</option>
              </select>
            </div>
            <div>
              <label for="skill-name-input" class="block text-xs font-semibold text-slate-700 mb-1">Nombre de la Habilidad *</label>
              <input id="skill-name-input" list="skills-list" name="name" required placeholder="Ej: Soldadura TIG / Excel / Autoelevador..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              <datalist id="skills-list">${skillOptions}</datalist>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="skill-level-select" class="block text-xs font-semibold text-slate-700 mb-1">Nivel *</label>
                <select id="skill-level-select" name="level" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  <option value="1">1 - Básico</option>
                  <option value="2" selected>2 - Intermedio</option>
                  <option value="3">3 - Avanzado</option>
                  <option value="4">4 - Experto</option>
                </select>
              </div>
              <div>
                <label for="skill-years-input" class="block text-xs font-semibold text-slate-700 mb-1">Años Práctica</label>
                <input id="skill-years-input" type="number" name="yearsExperience" min="1" max="50" value="2" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>
            <div>
              <label for="skill-notes-input" class="block text-xs font-semibold text-slate-700 mb-1">Detalles / Evidencia de Experiencia</label>
              <textarea id="skill-notes-input" name="notes" rows="2" placeholder="Ej: 4 años en frigorífico anterior realizando mantenimiento mecánico..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"></textarea>
            </div>

            <div class="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">Cancelar</button>
              <button type="submit" class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg">Guardar Habilidad</button>
            </div>
          </form>
        </div>
      </div>
    `);

    const form = document.getElementById('skill-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(form);
        store.addSkillToEmployee(this.selectedEmployeeForModal, {
          name: formData.get('name')?.trim(),
          source: formData.get('source'),
          level: Number(formData.get('level')),
          yearsExperience: Number(formData.get('yearsExperience')),
          notes: formData.get('notes')?.trim()
        });
        Notifier.showToast('Habilidad registrada en el legajo del colaborador', 'success');
        this.closeModal();
      });
    }
  }

  renderAddCredModal(container) {
    const emp = store.getEmployeeById(this.selectedEmployeeForModal);
    const empName = emp ? `${emp.firstName} ${emp.lastName}` : 'Colaborador';

    const credOptions = Object.entries(CREDENTIAL_TYPES).map(([k, v]) =>
      `<option value="${k}">${v.label}</option>`
    ).join('');

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="cred-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <div>
              <h2 id="cred-modal-title" class="font-bold text-base">Registrar Habilitación / Carnet</h2>
              <p class="text-xs text-slate-200">${Sanitizer.escapeHTML(empName)}</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar formulario de habilitación">
              ${ICONS.x}
            </button>
          </div>
          <form id="cred-form" class="p-5 overflow-y-auto space-y-4">
            <div id="cred-form-error" role="alert" class="hidden p-2.5 rounded-lg bg-red-100 text-red-900 border border-red-300 text-xs font-medium"></div>
            <div>
              <label for="cred-type-select" class="block text-xs font-semibold text-slate-700 mb-1">Tipo de Habilitación *</label>
              <select name="type" id="cred-type-select" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                ${credOptions}
              </select>
            </div>
            <fieldset id="driver-categories-container" class="space-y-1">
              <legend class="block text-xs font-semibold text-slate-700 mb-1">Categorías de Conducción (Para Choferes):</legend>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <label for="cat-a" class="flex items-center gap-2 min-h-[36px] cursor-pointer"><input id="cat-a" type="checkbox" name="categories" value="A (Moto)"> A (Moto)</label>
                <label for="cat-b" class="flex items-center gap-2 min-h-[36px] cursor-pointer"><input id="cat-b" type="checkbox" name="categories" value="B (Auto/Camioneta)" checked> B (Auto/Camioneta)</label>
                <label for="cat-c" class="flex items-center gap-2 min-h-[36px] cursor-pointer"><input id="cat-c" type="checkbox" name="categories" value="C (Camión)"> C (Camión)</label>
                <label for="cat-e" class="flex items-center gap-2 min-h-[36px] cursor-pointer"><input id="cat-e" type="checkbox" name="categories" value="E (Articulado)"> E (Articulado)</label>
                <label for="cat-lnh" class="flex items-center gap-2 min-h-[36px] cursor-pointer"><input id="cat-lnh" type="checkbox" name="categories" value="LNH (CNRT Cargas)"> LNH (CNRT Cargas)</label>
                <label for="cat-lnh-pel" class="flex items-center gap-2 min-h-[36px] cursor-pointer"><input id="cat-lnh-pel" type="checkbox" name="categories" value="LNH (CNRT Peligrosas)"> LNH (Peligrosas)</label>
              </div>
            </fieldset>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="cred-number-input" class="block text-xs font-semibold text-slate-700 mb-1">N° de Licencia / Certificado</label>
                <input id="cred-number-input" type="text" name="number" placeholder="Ej: 32.458.912" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="cred-issue-date" class="block text-xs font-semibold text-slate-700 mb-1">Fecha de Emisión</label>
                <input id="cred-issue-date" type="date" name="issueDate" value="${new Date().toISOString().split('T')[0]}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>
            <div>
              <label for="cred-expiration-date" class="block text-xs font-semibold text-slate-700 mb-1">Fecha de Vencimiento * (Activa Semáforo)</label>
              <input id="cred-expiration-date" type="date" name="expirationDate" required class="w-full px-3 py-2 border-2 border-blue-600 rounded-lg text-sm font-semibold">
            </div>

            <!-- Adjunto Real de Foto / PDF del Carnet -->
            <div>
              <label for="cred-file-input" class="block text-xs font-semibold text-slate-700 mb-1">Adjuntar Foto / Comprobante (Frente o Carnet)</label>
              <input type="file" id="cred-file-input" accept="image/*,application/pdf" class="w-full text-xs text-slate-700 file:mr-3 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-800 hover:file:bg-blue-100">
              <p class="text-xs text-slate-600 mt-1">Límite de seguridad: 5 MB por archivo.</p>
            </div>

            <div class="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">Cancelar</button>
              <button type="submit" id="cred-submit-btn" class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-lg">Registrar Habilitación</button>
            </div>
          </form>
        </div>
      </div>
    `);

    const form = document.getElementById('cred-form');
    const fileInput = document.getElementById('cred-file-input');
    const submitBtn = document.getElementById('cred-submit-btn');
    const errorBox = document.getElementById('cred-form-error');

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (errorBox) errorBox.classList.add('hidden');

        const formData = new FormData(form);
        const categories = formData.getAll('categories');

        if (fileInput && fileInput.files && fileInput.files[0]) {
          const file = fileInput.files[0];
          if (file.size > 5 * 1024 * 1024) {
            if (errorBox) {
              errorBox.textContent = 'El archivo supera el límite de seguridad de 5 MB.';
              errorBox.classList.remove('hidden');
            }
            Notifier.showToast('El archivo supera el límite de seguridad de 5 MB.', 'warning');
            return;
          }
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.setAttribute('aria-busy', 'true');
          submitBtn.textContent = 'Procesando...';
        }

        try {
          let attachmentData = null;
          if (fileInput && fileInput.files && fileInput.files[0]) {
            const file = fileInput.files[0];
            if (submitBtn) submitBtn.textContent = 'Subiendo comprobante...';
            Notifier.showToast('Subiendo comprobante a la nube...', 'info');
            try {
              const uploadRes = await ImageUploadService.uploadImage(file, `carnet_${this.selectedEmployeeForModal}_${formData.get('type')}`);
              attachmentData = uploadRes.url;
              if (uploadRes.provider === 'cloudinary') {
                Notifier.showToast('Comprobante alojado en Cloudinary con éxito', 'success');
              } else if (uploadRes.provider === 'imgbb') {
                Notifier.showToast('Comprobante alojado en ImgBB (fallback) con éxito', 'success');
              } else {
                Notifier.showToast('Comprobante preservado localmente (respaldo offline)', 'info');
              }
            } catch (uploadErr) {
              console.error('Error al subir comprobante:', uploadErr);
              Notifier.showToast('Falla de red remota, preservando comprobante localmente', 'warning');
              attachmentData = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.readAsDataURL(file);
              });
            }
          }

          store.addCredentialToEmployee(this.selectedEmployeeForModal, {
            type: formData.get('type'),
            customLabel: CREDENTIAL_TYPES[formData.get('type')]?.label || 'Habilitación',
            number: formData.get('number')?.trim(),
            categories,
            issueDate: formData.get('issueDate'),
            expirationDate: formData.get('expirationDate'),
            attachment: attachmentData
          });

          Notifier.showToast('Habilitación y comprobante incorporados al semáforo', 'success');
          this.closeModal();
        } catch (err) {
          if (errorBox) {
            errorBox.textContent = err.message || 'No se pudo registrar la habilitación.';
            errorBox.classList.remove('hidden');
          }
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.removeAttribute('aria-busy');
            submitBtn.textContent = 'Registrar Habilitación';
          }
        }
      });
    }
  }

  renderNewCourseModal(container) {
    const employees = store.getEmployees();
    const catOptions = Object.entries(TRAINING_CATEGORIES).map(([k, v]) =>
      `<option value="${k}">${v.label}</option>`
    ).join('');

    const empCheckboxes = employees.map(emp => `
      <label for="course-emp-${emp.id}" class="flex items-center gap-2 p-2 hover:bg-slate-100 rounded cursor-pointer text-xs min-h-[40px]">
        <input id="course-emp-${emp.id}" type="checkbox" name="participants" value="${emp.id}" checked>
        <span class="font-medium text-slate-900">${Sanitizer.escapeHTML(emp.firstName + ' ' + emp.lastName)}</span>
        <span class="text-slate-600">(${Sanitizer.escapeHTML(emp.role)})</span>
      </label>
    `).join('');

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="course-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <h2 id="course-modal-title" class="font-bold text-lg">Agendar Nueva Capacitación</h2>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar formulario de capacitación">
              ${ICONS.x}
            </button>
          </div>
          <form id="course-form" class="p-5 overflow-y-auto space-y-4">
            <div>
              <label for="course-title-input" class="block text-xs font-semibold text-slate-700 mb-1">Título del Curso / Capacitación *</label>
              <input id="course-title-input" type="text" name="title" required placeholder="Ej: Curso Anual BPM / Manejo Defensivo" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="course-category-select" class="block text-xs font-semibold text-slate-700 mb-1">Área / Categoría *</label>
                <select id="course-category-select" name="category" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  ${catOptions}
                </select>
              </div>
              <div>
                <label for="course-date-input" class="block text-xs font-semibold text-slate-700 mb-1">Fecha Programada *</label>
                <input id="course-date-input" type="date" name="date" required value="${new Date().toISOString().split('T')[0]}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="course-duration-input" class="block text-xs font-semibold text-slate-700 mb-1">Duración (Horas)</label>
                <input id="course-duration-input" type="number" name="durationHours" min="1" max="40" value="4" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="course-instructor-input" class="block text-xs font-semibold text-slate-700 mb-1">Instructor / Capacitador *</label>
                <input id="course-instructor-input" type="text" name="instructorName" required placeholder="Nombre del docente" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>
            <div>
              <label for="course-description-input" class="block text-xs font-semibold text-slate-700 mb-1">Temario</label>
              <textarea id="course-description-input" name="description" rows="2" placeholder="Detalle los contenidos..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"></textarea>
            </div>
            <fieldset>
              <legend class="block text-xs font-semibold text-slate-700 mb-1">Convocados:</legend>
              <div class="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 bg-slate-50 space-y-1">
                ${empCheckboxes || '<p class="text-xs text-slate-600 p-2">No hay colaboradores activos para convocar.</p>'}
              </div>
            </fieldset>

            <div class="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">Cancelar</button>
              <button type="submit" class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg">Agendar Curso</button>
            </div>
          </form>
        </div>
      </div>
    `);

    const form = document.getElementById('course-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(form);
        const participantIds = formData.getAll('participants');

        const participants = participantIds.map(id => {
          const emp = store.getEmployeeById(id);
          return {
            employeeId: id,
            employeeName: emp ? `${emp.firstName} ${emp.lastName}` : 'Colaborador',
            attended: false,
            passed: false,
            score: null,
            signature: null,
            signatureHash: null,
            signedAt: null
          };
        });

        store.addCourse({
          title: formData.get('title')?.trim(),
          category: formData.get('category'),
          date: formData.get('date'),
          durationHours: Number(formData.get('durationHours')),
          instructorName: formData.get('instructorName')?.trim(),
          description: formData.get('description')?.trim(),
          status: 'SCHEDULED',
          participants
        });

        Notifier.showToast('Capacitación programada con participantes convocados', 'success');
        this.closeModal();
      });
    }
  }

  renderNewEppDeliveryModal(container) {
    const employees = store.getEmployees();
    const catalog = store.getEppCatalog();
    const today = new Date().toISOString().split('T')[0];

    const empOptions = employees.map(e => `
      <option value="${e.id}">${Sanitizer.escapeHTML(e.firstName + ' ' + e.lastName)} (${Sanitizer.escapeHTML(e.role)})</option>
    `).join('');

    const catalogEntries = Object.values(catalog);
    const eppOptions = catalogEntries.map(item => `
      <option value="${item.id}" data-standard="${Sanitizer.escapeHTML(item.standard)}" data-days="${item.renewalDays}">
        ${Sanitizer.escapeHTML(item.name)} (${Sanitizer.escapeHTML(item.standard)})
      </option>
    `).join('');

    const defaultEpp = catalogEntries[0] || {};
    const defaultRenewal = new Date();
    defaultRenewal.setDate(defaultRenewal.getDate() + (defaultEpp.renewalDays || 180));
    const defaultExpDate = defaultRenewal.toISOString().split('T')[0];

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="epp-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <div>
              <h2 id="epp-modal-title" class="font-bold text-base flex items-center gap-2">
                ${ICONS.shield}
                <span>Nueva Entrega de EPP (Res. SRT 299/11)</span>
              </h2>
              <p class="text-xs text-slate-200">Constancia digital con validez para auditorías de Higiene y Seguridad</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar formulario de EPP">
              ${ICONS.x}
            </button>
          </div>

          <form id="epp-delivery-form" class="p-5 overflow-y-auto space-y-4">
            <div id="epp-form-error" role="alert" class="hidden p-2.5 rounded-lg bg-red-100 text-red-900 border border-red-300 text-xs font-medium"></div>
            <div>
              <label for="epp-emp-select" class="block text-xs font-semibold text-slate-700 mb-1">Colaborador Destinatario *</label>
              <select id="epp-emp-select" name="employeeId" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                ${empOptions}
              </select>
            </div>

            <div>
              <label for="modal-epp-selector" class="block text-xs font-semibold text-slate-700 mb-1">Elemento de Protección Personal (Catálogo Normado) *</label>
              <select id="modal-epp-selector" name="eppId" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                ${eppOptions}
              </select>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="epp-brand-input" class="block text-xs font-semibold text-slate-700 mb-1">Marca / Modelo / Talle *</label>
                <input id="epp-brand-input" type="text" name="brandModel" required placeholder="Ej: Voran Energy Sport T42" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="modal-epp-standard" class="block text-xs font-semibold text-slate-700 mb-1">Certificación Técnica *</label>
                <input type="text" id="modal-epp-standard" name="standard" value="${Sanitizer.escapeHTML(defaultEpp.standard || '')}" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-slate-50">
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label for="epp-quantity-input" class="block text-xs font-semibold text-slate-700 mb-1">Cantidad *</label>
                <input id="epp-quantity-input" type="number" name="quantity" min="1" max="50" value="1" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="modal-epp-date" class="block text-xs font-semibold text-slate-700 mb-1">Fecha Entrega *</label>
                <input type="date" id="modal-epp-date" name="deliveryDate" value="${today}" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="modal-epp-expiration" class="block text-xs font-semibold text-slate-700 mb-1">Próximo Recambio *</label>
                <input type="date" id="modal-epp-expiration" name="expirationDate" value="${defaultExpDate}" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-blue-700">
              </div>
            </div>

            <div class="p-3 bg-amber-50 rounded-lg border border-amber-300">
              <label for="epp-trained-checkbox" class="flex items-start gap-2 cursor-pointer text-xs text-amber-950">
                <input id="epp-trained-checkbox" type="checkbox" name="trainedInUse" checked class="mt-0.5 rounded text-blue-700">
                <span><strong>Capacitación recibida (Art. 3 Res. SRT 299/11):</strong> El trabajador declara haber sido instruido sobre el uso correcto, cuidado y conservación de este EPP.</span>
              </label>
            </div>

            <!-- Firma Táctil en Pantalla -->
            <div class="space-y-1.5">
              <label for="signature-canvas" class="block text-xs font-bold text-slate-800">Firma Táctil de Recepción del Trabajador *</label>
              <div class="border-2 border-dashed border-slate-300 rounded-lg bg-slate-50 overflow-hidden">
                <canvas id="signature-canvas" width="460" height="150" aria-label="Firma táctil de recepción de EPP" class="signature-canvas w-full h-[150px]"></canvas>
              </div>
              <div class="flex flex-wrap justify-between items-center gap-2 pt-1 text-xs">
                <button type="button" data-action="clear-signature" class="touch-target px-3 py-1.5 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg font-medium inline-flex items-center gap-1.5">
                  ${ICONS.refresh}
                  <span>Limpiar Firma</span>
                </button>
                <span class="text-slate-600 text-xs">Se estampará hash SHA-256</span>
              </div>
            </div>

            <div class="flex flex-wrap justify-end gap-3 pt-3 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">Cancelar</button>
              <button type="submit" class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg">Registrar y Sellar Entrega</button>
            </div>
          </form>
        </div>
      </div>
    `);

    const canvas = document.getElementById('signature-canvas');
    if (canvas) {
      this.signaturePadInstance = new DigitalSignaturePad(canvas);
    }

    const eppSelect = document.getElementById('modal-epp-selector');
    const stdInput = document.getElementById('modal-epp-standard');
    const expInput = document.getElementById('modal-epp-expiration');
    const dateInput = document.getElementById('modal-epp-date');

    if (eppSelect && stdInput && expInput && dateInput) {
      eppSelect.addEventListener('change', () => {
        const opt = eppSelect.selectedOptions[0];
        if (opt) {
          const std = opt.getAttribute('data-standard');
          const days = Number(opt.getAttribute('data-days')) || 180;
          stdInput.value = std;

          const base = new Date(dateInput.value || today);
          base.setDate(base.getDate() + days);
          expInput.value = base.toISOString().split('T')[0];
        }
      });
    }

    const form = document.getElementById('epp-delivery-form');
    const errorBox = document.getElementById('epp-form-error');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (this.signaturePadInstance && this.signaturePadInstance.isEmpty()) {
          if (errorBox) {
            errorBox.textContent = 'Por favor solicite la firma táctil del trabajador antes de confirmar.';
            errorBox.classList.remove('hidden');
          }
          Notifier.showToast('Por favor solicite la firma táctil del trabajador antes de confirmar.', 'warning');
          return;
        }

        const formData = new FormData(form);
        const empId = formData.get('employeeId');
        const emp = store.getEmployeeById(empId);
        const empName = emp ? `${emp.firstName} ${emp.lastName}` : 'Colaborador';
        const signedAt = new Date().toISOString();

        const signatureData = this.signaturePadInstance ? this.signaturePadInstance.toDataURL() : null;
        const signatureHash = signatureData ? await DigitalSignaturePad.computeForensicHash(signatureData, empName, signedAt) : null;

        const selectedEppItem = catalog[formData.get('eppId')] || {};

        store.addEppDelivery({
          employeeId: empId,
          eppId: formData.get('eppId'),
          eppName: selectedEppItem.name || 'EPP',
          brandModel: formData.get('brandModel')?.trim(),
          standard: formData.get('standard')?.trim(),
          quantity: Number(formData.get('quantity')),
          deliveryDate: formData.get('deliveryDate'),
          expirationDate: formData.get('expirationDate'),
          trainedInUse: formData.get('trainedInUse') !== null,
          signature: signatureData,
          signatureHash,
          signedAt
        });

        Notifier.showToast('Constancia de EPP registrada y conformada conforme a Res. SRT 299/11', 'success');
        this.closeModal();
      });
    }
  }

  renderRequestLeaveModal(container) {
    const session = store.getSession();
    const isEmployee = session?.role === 'EMPLOYEE';
    const employees = store.getEmployees();

    let empSelectHtml = '';
    if (isEmployee) {
      const currentEmp = store.getEmployeeById(session.employeeId);
      empSelectHtml = `
        <input type="hidden" name="employeeId" value="${currentEmp.id}">
        <p class="text-sm font-semibold text-slate-900">${Sanitizer.escapeHTML(currentEmp.firstName + ' ' + currentEmp.lastName)}</p>
        <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(currentEmp.role)}</p>
      `;
    } else {
      const options = employees.map(e =>
        `<option value="${e.id}">${Sanitizer.escapeHTML(e.firstName + ' ' + e.lastName)} (${Sanitizer.escapeHTML(e.role)})</option>`
      ).join('');
      empSelectHtml = `
        <select id="leave-emp-select" name="employeeId" required class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
          ${options}
        </select>
      `;
    }

    const typeOptions = Object.values(LEAVE_TYPES).map(t =>
      `<option value="${t.code}">${Sanitizer.escapeHTML(t.label)}</option>`
    ).join('');

    const today = new Date().toISOString().split('T')[0];

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="leave-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center gap-2">
            <div>
              <h2 id="leave-modal-title" class="font-bold text-base">Solicitar Licencia / Vacaciones</h2>
              <p class="text-xs text-slate-200">Gestión de ausentismo y saldo normativo (LCT 20.744)</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar formulario de licencia">
              ${ICONS.x}
            </button>
          </div>

          <form id="leave-request-form" class="p-5 overflow-y-auto space-y-4">
            <div id="leave-form-error" role="alert" class="hidden p-2.5 rounded-lg bg-red-100 text-red-900 border border-red-300 text-xs font-medium"></div>
            <div>
              ${isEmployee ? '<span class="block text-xs font-semibold text-slate-700 mb-1">Colaborador *</span>' : '<label for="leave-emp-select" class="block text-xs font-semibold text-slate-700 mb-1">Colaborador *</label>'}
              ${empSelectHtml}
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="modal-leave-type" class="block text-xs font-semibold text-slate-700 mb-1">Tipo de Licencia *</label>
                <select name="type" id="modal-leave-type" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  ${typeOptions}
                </select>
              </div>
              <div>
                <label for="modal-leave-days" class="block text-xs font-semibold text-slate-700 mb-1">Días Solicitados</label>
                <input type="number" id="modal-leave-days" name="days" value="1" min="1" readonly class="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-sm font-bold text-blue-700">
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label for="modal-leave-start" class="block text-xs font-semibold text-slate-700 mb-1">Fecha Desde *</label>
                <input type="date" id="modal-leave-start" name="startDate" required value="${today}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="modal-leave-end" class="block text-xs font-semibold text-slate-700 mb-1">Fecha Hasta *</label>
                <input type="date" id="modal-leave-end" name="endDate" required value="${today}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>

            <div>
              <label for="leave-reason-input" class="block text-xs font-semibold text-slate-700 mb-1">Motivo / Justificación *</label>
              <textarea id="leave-reason-input" name="reason" rows="2" required placeholder="Detalle el motivo de la ausencia..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"></textarea>
            </div>

            <div id="leave-cert-container">
              <label for="modal-leave-file" class="block text-xs font-semibold text-slate-700 mb-1">Adjuntar Certificado Médico o Comprobante (Opcional)</label>
              <input type="file" id="modal-leave-file" accept="image/*,application/pdf" class="w-full text-xs text-slate-700 file:mr-3 file:py-2.5 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-800 hover:file:bg-blue-100">
              <p class="text-xs text-slate-600 mt-1">Se redimensiona automáticamente a 1080p y se aloja en la nube.</p>
            </div>

            <div class="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">Cancelar</button>
              <button type="submit" id="leave-submit-btn" class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold rounded-lg">Registrar Solicitud</button>
            </div>
          </form>
        </div>
      </div>
    `);

    const startInp = document.getElementById('modal-leave-start');
    const endInp = document.getElementById('modal-leave-end');
    const daysInp = document.getElementById('modal-leave-days');

    const updateDays = () => {
      const s = startInp?.value;
      const e = endInp?.value;
      if (s && e) {
        const d = LeaveEngine.calculateDaysBetween(s, e);
        if (daysInp) daysInp.value = d > 0 ? d : 1;
      }
    };

    startInp?.addEventListener('change', updateDays);
    endInp?.addEventListener('change', updateDays);

    const form = document.getElementById('leave-request-form');
    const fileInput = document.getElementById('modal-leave-file');
    const submitBtn = document.getElementById('leave-submit-btn');
    const errorBox = document.getElementById('leave-form-error');

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (errorBox) errorBox.classList.add('hidden');

        const formData = new FormData(form);
        const empId = formData.get('employeeId');
        const startDate = formData.get('startDate');
        const endDate = formData.get('endDate');

        const allLeaves = store.getLeaves();
        if (LeaveEngine.hasOverlap(allLeaves, empId, startDate, endDate)) {
          if (errorBox) {
            errorBox.textContent = 'Ya existe una licencia registrada o pendiente que se solapa con estas fechas.';
            errorBox.classList.remove('hidden');
          }
          Notifier.showToast('Ya existe una licencia que se solapa con estas fechas.', 'warning');
          return;
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.setAttribute('aria-busy', 'true');
          submitBtn.textContent = 'Procesando...';
        }

        try {
          let certUrl = null;
          if (fileInput && fileInput.files && fileInput.files[0]) {
            const file = fileInput.files[0];
            if (submitBtn) submitBtn.textContent = 'Subiendo certificado...';
            Notifier.showToast('Subiendo certificado a la nube...', 'info');
            try {
              const uploadRes = await ImageUploadService.uploadImage(file, `cert_${empId}_${startDate}`);
              certUrl = uploadRes.url;
              Notifier.showToast('Certificado alojado con éxito', 'success');
            } catch (err) {
              console.warn('Error subiendo certificado, guardando local:', err);
              certUrl = await new Promise(r => {
                const reader = new FileReader();
                reader.onload = () => r(reader.result);
                reader.readAsDataURL(file);
              });
            }
          }

          store.requestLeave({
            employeeId: empId,
            type: formData.get('type'),
            startDate,
            endDate,
            days: Number(daysInp.value) || 1,
            reason: formData.get('reason'),
            certificateUrl: certUrl
          });

          Notifier.showToast('Solicitud de licencia registrada exitosamente', 'success');
          this.closeModal();
        } catch (err) {
          if (errorBox) {
            errorBox.textContent = err.message || 'Error al registrar la solicitud.';
            errorBox.classList.remove('hidden');
          }
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.removeAttribute('aria-busy');
            submitBtn.textContent = 'Registrar Solicitud';
          }
        }
      });
    }
  }

  toggleSidebar() {
    this.isSidebarCollapsed = !this.isSidebarCollapsed;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('talenttrack_sidebar_collapsed', this.isSidebarCollapsed ? 'true' : 'false');
    }
    this.applySidebarLayout();
  }

  toggleMobileDrawer() {
    this.isMobileDrawerOpen = !this.isMobileDrawerOpen;
    this.applyMobileDrawer();
  }

  closeMobileDrawer() {
    if (this.isMobileDrawerOpen) {
      this.isMobileDrawerOpen = false;
      this.applyMobileDrawer();
    }
  }

  applyMobileDrawer() {
    const sidebar = document.getElementById('app-sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (!sidebar || !backdrop) return;

    if (this.isMobileDrawerOpen) {
      sidebar.classList.remove('-translate-x-full');
      sidebar.classList.add('translate-x-0');
      backdrop.classList.remove('hidden');
    } else {
      sidebar.classList.add('-translate-x-full');
      sidebar.classList.remove('translate-x-0');
      backdrop.classList.add('hidden');
    }
  }

  applySidebarLayout() {
    const sidebar = document.getElementById('app-sidebar');
    const layout = document.getElementById('main-content-layout');
    const toggleIcon = document.getElementById('sidebar-toggle-icon');
    const companyCard = document.getElementById('sidebar-company-card');
    if (!sidebar || !layout) return;

    if (this.isSidebarCollapsed) {
      sidebar.classList.remove('w-64');
      sidebar.classList.add('w-20');
      layout.classList.remove('lg:ml-64');
      layout.classList.add('lg:ml-20');
      if (toggleIcon) toggleIcon.style.transform = 'rotate(180deg)';
      if (companyCard) companyCard.classList.add('hidden');
      document.querySelectorAll('.sidebar-text').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('[data-nav-tab]').forEach(btn => {
        btn.classList.add('justify-center');
      });
    } else {
      sidebar.classList.remove('w-20');
      sidebar.classList.add('w-64');
      layout.classList.remove('lg:ml-20');
      layout.classList.add('lg:ml-64');
      if (toggleIcon) toggleIcon.style.transform = 'rotate(0deg)';
      if (companyCard) companyCard.classList.remove('hidden');
      document.querySelectorAll('.sidebar-text').forEach(el => el.classList.remove('hidden'));
      document.querySelectorAll('[data-nav-tab]').forEach(btn => {
        btn.classList.remove('justify-center');
      });
    }
  }

  // --- Main View Rendering ---
  render() {
    this.updatePrintTimestamp();
    const appEl = document.getElementById('app-view');
    const sidebarEl = document.getElementById('app-sidebar');
    const mobileHeaderEl = document.getElementById('mobile-header');
    const layoutEl = document.getElementById('main-content-layout');
    if (!appEl) return;

    // 1. Enrutamiento cerrado por defecto (Regla 24): Si no está autenticado, renderizar Login
    if (!store.isAuthenticated()) {
      if (sidebarEl) sidebarEl.classList.add('hidden');
      if (mobileHeaderEl) mobileHeaderEl.classList.add('hidden');
      if (layoutEl) {
        layoutEl.classList.remove('lg:ml-64', 'lg:ml-20');
        layoutEl.classList.add('lg:ml-0');
      }
      this.renderLoginView(appEl);
      this.updateThemeToggleButtons();
      return;
    }

    const session = store.getSession();

    // Confinamiento estricto: El rol EMPLOYEE solo tiene acceso a su Portal Móvil
    if (session.role === 'EMPLOYEE') {
      if (sidebarEl) sidebarEl.classList.add('hidden');
      if (mobileHeaderEl) mobileHeaderEl.classList.add('hidden');
      if (layoutEl) {
        layoutEl.classList.remove('lg:ml-64', 'lg:ml-20');
        layoutEl.classList.add('lg:ml-0');
      }
      Sanitizer.renderTemplate(appEl, this.renderPortalTab());
      this.postRenderBindings();
      this.updateThemeToggleButtons();
      return;
    }

    // Rol HR_ADMIN: Mostrar Sidebar y Mobile Header
    if (sidebarEl) sidebarEl.classList.remove('hidden');
    if (mobileHeaderEl) mobileHeaderEl.classList.remove('hidden');
    if (layoutEl) {
      layoutEl.classList.remove('lg:ml-0');
      layoutEl.classList.add(this.isSidebarCollapsed ? 'lg:ml-20' : 'lg:ml-64');
    }
    this.applySidebarLayout();
    this.updateHeaderControls();

    const demoBannerHtml = store.isDemoDataActive() ? `
      <div class="mb-5 p-3 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950 no-print" role="note">
        <div class="flex items-center gap-2">
          <span class="px-2 py-0.5 rounded font-bold bg-amber-200 text-amber-950">[DEMO]</span>
          <span>Datos de muestra precargados localmente en navegador. Puede purgarlos para iniciar en limpio.</span>
        </div>
        <button type="button" data-action="purge-demo" class="touch-target px-3 py-1.5 bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-lg font-semibold transition">
          Purgar Datos Demo
        </button>
      </div>
    ` : '';

    let contentHtml = '';
    switch (this.currentTab) {
      case 'dashboard':
        contentHtml = this.renderDashboard();
        break;
      case 'employees':
        contentHtml = this.renderEmployeesTab();
        break;
      case 'skills':
        contentHtml = this.renderSkillsHunterTab();
        break;
      case 'training':
        contentHtml = this.renderTrainingTab();
        break;
      case 'epp':
        contentHtml = this.renderEppTab();
        break;
      case 'leaves':
        contentHtml = this.renderLeavesTab();
        break;
      case 'payroll':
        contentHtml = this.renderPayrollTab();
        break;
      case 'reports':
        contentHtml = this.renderReportsTab();
        break;
      default:
        contentHtml = this.renderDashboard();
    }

    Sanitizer.renderTemplate(appEl, `${demoBannerHtml}${contentHtml}`);
    this.postRenderBindings();
    this.updateThemeToggleButtons();
  }

  renderLoginView(container) {
    Sanitizer.renderTemplate(container, `
      <div class="min-h-[80vh] flex flex-col items-center justify-center p-4 gap-4">
        <div class="w-full max-w-md flex justify-end">
          <button type="button" data-action="toggle-theme" data-theme-toggle class="touch-target inline-flex items-center justify-center p-2.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg transition" aria-label="Cambiar tema claro u oscuro" aria-pressed="false">
            ${ICONS.moon}
          </button>
        </div>
        <div class="bg-white rounded-xl shadow-md border border-slate-200 max-w-md w-full p-6 sm:p-8 space-y-6">
          <div class="text-center space-y-2">
            <div class="w-14 h-14 bg-blue-700 rounded-xl mx-auto flex items-center justify-center text-white text-2xl font-bold">
              TT
            </div>
            <h1 class="text-2xl font-bold text-slate-900 tracking-tight">TalentTrack</h1>
            <p class="text-xs text-slate-600">Gestión de Recursos Humanos y Matriz de Competencias</p>
          </div>

          <div id="login-error-alert" role="alert" class="hidden p-3 rounded-lg bg-red-100 border border-red-300 text-xs text-red-900 font-medium"></div>

          <form id="login-form" class="space-y-4">
            <div>
              <label for="login-identifier" class="block text-xs font-semibold text-slate-700 mb-1">Usuario / Email de RRHH o DNI</label>
              <input type="text" id="login-identifier" required placeholder="ej: rrhh@lahuella.com o 32458912" class="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm">
            </div>
            <div>
              <label for="login-password" class="block text-xs font-semibold text-slate-700 mb-1">Contraseña o PIN</label>
              <input type="password" id="login-password" required placeholder="Ingrese su contraseña o PIN" class="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm">
              <p class="text-xs text-slate-600 mt-1">Colaboradores: PIN inicial equivalente a los últimos 4 dígitos de su DNI.</p>
            </div>

            <button type="submit" id="login-submit-btn" class="touch-target w-full py-3 bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-bold rounded-lg text-sm transition">
              Iniciar Sesión Segura
            </button>
          </form>

          <div class="pt-4 border-t border-slate-200 text-center">
            <p class="text-xs text-slate-600">Protegido con RateLimiter y aislamiento multi-empresa local</p>
          </div>
        </div>
      </div>
    `);

    const loginForm = document.getElementById('login-form');
    const loginBtn = document.getElementById('login-submit-btn');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('login-identifier')?.value;
        const pass = document.getElementById('login-password')?.value;
        const errorAlert = document.getElementById('login-error-alert');
        if (errorAlert) errorAlert.classList.add('hidden');

        if (loginBtn) {
          loginBtn.disabled = true;
          loginBtn.setAttribute('aria-busy', 'true');
          loginBtn.textContent = 'Verificando credenciales...';
        }

        try {
          const result = await AuthService.authenticate(store, id, pass);
          if (result.success) {
            Notifier.showToast(`Bienvenido/a, ${result.session.name}`, 'success');
          } else if (errorAlert) {
            errorAlert.textContent = result.error || 'Error al iniciar sesión.';
            errorAlert.classList.remove('hidden');
          }
        } finally {
          if (loginBtn && document.contains(loginBtn)) {
            loginBtn.disabled = false;
            loginBtn.removeAttribute('aria-busy');
            loginBtn.textContent = 'Iniciar Sesión Segura';
          }
        }
      });
    }
  }

  updateHeaderControls() {
    const session = store.getSession();
    const company = store.getCurrentCompany();

    const compNameEl = document.getElementById('header-company-name');
    if (compNameEl && company) {
      compNameEl.textContent = company.isDemo ? `[DEMO] ${company.name}` : company.name;
    }

    const indEl = document.getElementById('sidebar-company-industry');
    if (indEl && company) {
      indEl.textContent = company.industry || 'Industria y Servicios';
    }

    const userNameEl = document.getElementById('header-user-name');
    if (userNameEl && session) {
      userNameEl.textContent = session.name;
    }

    const credAlerts = ExpirationEngine.scanAlerts(store.getEmployees());
    const eppAlerts = EppEngine.scanEppAlerts(store.getEppDeliveries(), store.getEmployees());
    const alerts = [...credAlerts, ...eppAlerts];

    const badgeEl = document.getElementById('pending-alerts-badge');
    const mobileBadgeEl = document.getElementById('mobile-pending-alerts-badge');
    if (alerts.length > 0) {
      if (badgeEl) { badgeEl.textContent = alerts.length; badgeEl.classList.remove('hidden'); }
      if (mobileBadgeEl) { mobileBadgeEl.textContent = alerts.length; mobileBadgeEl.classList.remove('hidden'); }
    } else {
      if (badgeEl) badgeEl.classList.add('hidden');
      if (mobileBadgeEl) mobileBadgeEl.classList.add('hidden');
    }

    const eppBadgeEl = document.getElementById('pending-epp-badge');
    if (eppBadgeEl) {
      if (eppAlerts.length > 0) {
        eppBadgeEl.textContent = eppAlerts.length;
        eppBadgeEl.classList.remove('hidden');
      } else {
        eppBadgeEl.classList.add('hidden');
      }
    }

    const pendingLeaves = store.getLeaves().filter(l => l.status === 'PENDING');
    const leavesBadgeEl = document.getElementById('pending-leaves-badge');
    if (leavesBadgeEl) {
      if (pendingLeaves.length > 0) {
        leavesBadgeEl.textContent = pendingLeaves.length;
        leavesBadgeEl.classList.remove('hidden');
      } else {
        leavesBadgeEl.classList.add('hidden');
      }
    }

    const pendingPayslips = store.getPayslips().filter(ps => ps.status === 'PENDING_SIGNATURE');
    const payslipsBadgeEl = document.getElementById('pending-payslips-badge');
    if (payslipsBadgeEl) {
      if (pendingPayslips.length > 0) {
        payslipsBadgeEl.textContent = pendingPayslips.length;
        payslipsBadgeEl.classList.remove('hidden');
      } else {
        payslipsBadgeEl.classList.add('hidden');
      }
    }

    // Blindaje de Visibilidad RBAC en DOM (Regla 11)
    const isEmployee = session && session.role === 'EMPLOYEE';

    document.querySelectorAll('[data-nav-tab]').forEach(btn => {
      if (isEmployee) {
        btn.classList.add('hidden');
        btn.style.setProperty('display', 'none', 'important');
        btn.setAttribute('aria-selected', 'false');
      } else {
        btn.classList.remove('hidden');
        btn.style.removeProperty('display');
        const tabId = btn.getAttribute('data-nav-tab');
        const isActive = tabId === this.currentTab;
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        const baseClasses = 'touch-target w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs transition cursor-pointer';
        const collapsedClasses = this.isSidebarCollapsed ? 'justify-center' : '';

        if (isActive) {
          btn.className = `${baseClasses} ${collapsedClasses} font-semibold bg-blue-50 text-blue-800`;
        } else {
          btn.className = `${baseClasses} ${collapsedClasses} font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100`;
        }
      }
    });
  }

  renderDashboard() {
    const employees = store.getEmployees();
    const courses = store.getCourses();
    const credAlerts = ExpirationEngine.scanAlerts(employees);
    const eppAlerts = EppEngine.scanEppAlerts(store.getEppDeliveries(), employees);
    const alerts = [...credAlerts, ...eppAlerts].sort((a, b) => (a.daysRemaining ?? 999) - (b.daysRemaining ?? 999));

    const totalEmployees = employees.length;
    const criticalAlerts = alerts.filter(a => a.status.code === 'EXPIRED' || a.status.code === 'URGENT').length;
    const warningAlerts = alerts.filter(a => a.status.code === 'WARNING_HIGH' || a.status.code === 'WARNING_MEDIUM').length;
    const scheduledCourses = courses.filter(c => c.status === 'SCHEDULED').length;

    const alertsRows = alerts.map(a => {
      const cats = (a.categories || []).length > 0 ? a.categories.join(', ') : 'General';
      return `
      <tr class="border-b border-slate-100 hover:bg-slate-50 transition">
        <td class="py-3 px-3 whitespace-nowrap">
          <span class="${a.status.badgeClass}">
            ${Sanitizer.escapeHTML(a.status.label)}
          </span>
        </td>
        <td class="py-3 px-3 font-semibold text-slate-900 text-xs">${Sanitizer.escapeHTML(a.employeeName)}</td>
        <td class="py-3 px-3 text-xs text-slate-700 max-w-[160px] leading-tight">${Sanitizer.escapeHTML(a.employeeRole)}</td>
        <td class="py-3 px-3 text-xs font-medium text-slate-800 max-w-[180px] leading-tight">${Sanitizer.escapeHTML(a.credentialLabel)}</td>
        <td class="py-3 px-3 text-xs text-slate-600 max-w-[210px] leading-snug break-words">${Sanitizer.escapeHTML(cats)}</td>
        <td class="py-3 px-3 text-xs font-semibold whitespace-nowrap tabular-nums ${a.daysRemaining < 0 ? 'text-red-700' : 'text-amber-800'}">
          ${Sanitizer.escapeHTML(a.formattedDate)} (${a.daysRemaining !== null ? `${a.daysRemaining}d` : '-'})
        </td>
        <td class="py-3 px-3 text-right whitespace-nowrap">
          <div class="flex items-center justify-end gap-1.5">
            <button type="button" data-action="send-whatsapp-alert" data-emp-id="${a.employeeId}" data-cred-id="${a.credentialId}" class="touch-target inline-flex items-center justify-center p-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg transition shrink-0" aria-label="Avisar vencimiento por WhatsApp a ${Sanitizer.escapeHTML(a.employeeName)}" title="Avisar por WhatsApp">
              ${WHATSAPP_ICON_SVG}
            </button>
            <button type="button" data-action="open-modal-edit-employee" data-id="${a.employeeId}" class="touch-target inline-flex items-center justify-center p-2 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-300 rounded-lg transition shrink-0" aria-label="Ver o editar legajo de ${Sanitizer.escapeHTML(a.employeeName)}" title="Legajo (Ver / Editar)">
              ${DOSSIER_ICON_SVG}
            </button>
          </div>
        </td>
      </tr>
    `;
    }).join('');

    return `
      <div class="space-y-6">
        <div class="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Tablero de Control y Vencimientos</h1>
            <p class="text-xs text-slate-600 mt-0.5">Monitoreo operativo de habilitaciones, recambio de EPP y agenda de capacitaciones.</p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="bg-white rounded-xl p-5 border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">${ICONS.usersLg}</div>
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-600">Colaboradores</p>
              <p class="text-2xl font-bold text-slate-900 tabular-nums">${totalEmployees}</p>
            </div>
          </div>
          <div class="bg-white rounded-xl p-5 border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-red-100 text-red-800 flex items-center justify-center shrink-0">${ICONS.alertCircleLg}</div>
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-600">Críticos (&lt; 7d)</p>
              <p class="text-2xl font-bold text-red-700 tabular-nums">${criticalAlerts}</p>
            </div>
          </div>
          <div class="bg-white rounded-xl p-5 border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">${ICONS.alertTriangleLg}</div>
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-600">Por Vencer (&lt; 30d)</p>
              <p class="text-2xl font-bold text-amber-800 tabular-nums">${warningAlerts}</p>
            </div>
          </div>
          <div class="bg-white rounded-xl p-5 border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">${ICONS.graduationLg}</div>
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-600">Cursos en Agenda</p>
              <p class="text-2xl font-bold text-slate-900 tabular-nums">${scheduledCourses}</p>
            </div>
          </div>
        </div>

        <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div class="p-5 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3">
            <div>
              <h2 class="text-lg font-bold text-slate-900">Semáforo de Habilitaciones y Despacho de Alertas</h2>
              <p class="text-xs text-slate-600">Alertas tempranas para choferes de reparto y operarios con notificación directa por WhatsApp.</p>
            </div>
            <div class="flex gap-2">
              <button type="button" data-action="export-audit-csv" class="touch-target px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 inline-flex items-center gap-1.5 transition">
                ${ICONS.download}
                <span>Descargar Auditoría CSV</span>
              </button>
            </div>
          </div>
          <div class="overflow-x-auto">
            ${alerts.length > 0 ? `
              <table class="w-full text-left text-sm">
                <thead class="bg-slate-50 text-slate-700 text-xs uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th class="py-3 px-3 whitespace-nowrap">Estado</th>
                    <th class="py-3 px-3 whitespace-nowrap">Colaborador</th>
                    <th class="py-3 px-3 whitespace-nowrap">Puesto</th>
                    <th class="py-3 px-3 whitespace-nowrap">Habilitación</th>
                    <th class="py-3 px-3">Categoría</th>
                    <th class="py-3 px-3 whitespace-nowrap">Vencimiento</th>
                    <th class="py-3 px-3 text-right whitespace-nowrap">Acción Rápida</th>
                  </tr>
                </thead>
                <tbody>${alertsRows}</tbody>
              </table>
            ` : `
              <div class="p-8 text-center text-slate-600 text-sm space-y-2">
                <p class="font-semibold text-slate-800">Sin habilitaciones vencidas ni próximas a vencer</p>
                <p class="text-xs text-slate-600">${employees.length === 0 ? 'No hay colaboradores cargados todavía.' : 'Todo el personal registrado se encuentra al día.'}</p>
              </div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  renderEmployeesTab() {
    const employees = store.getEmployees();

    const employeeCards = employees.map(emp => {
      const initials = ((emp.firstName?.[0] || '') + (emp.lastName?.[0] || '')).toUpperCase() || 'TT';

      const skillsHtml = (emp.skills || []).map(s => {
        const isPrev = s.source === 'PREVIOUS_EXPERIENCE';
        return `
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${isPrev ? 'bg-teal-50 text-teal-900 border border-teal-300' : 'bg-slate-100 text-slate-800 border border-slate-200'}">
            ${isPrev ? ICONS.award : ICONS.briefcase}
            <span>${Sanitizer.escapeHTML(s.name)}</span>
            <span class="text-xs font-bold ${isPrev ? 'text-teal-800' : 'text-slate-700'}">Nv.${s.level}</span>
          </span>
        `;
      }).join('');

      const credsHtml = (emp.credentials || []).map(c => {
        const evalRes = ExpirationEngine.evaluateDate(c.expirationDate);
        return `
          <div class="py-2.5 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-bold text-slate-900 truncate">${Sanitizer.escapeHTML(c.customLabel || c.type)}</span>
              <span class="${evalRes.status.badgeClass}">
                ${Sanitizer.escapeHTML(evalRes.status.label)}
              </span>
            </div>
            ${(c.categories || []).length > 0 ? `
              <p class="text-xs text-slate-600 leading-tight">${Sanitizer.escapeHTML(c.categories.join(', '))}</p>
            ` : ''}
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="text-slate-600">Vence: <strong class="${evalRes.daysRemaining < 0 ? 'text-red-700' : 'text-slate-800'}">${Sanitizer.escapeHTML(evalRes.formattedDate)}</strong></span>
              ${c.attachment ? `
                <button type="button" data-action="view-document" data-emp-id="${emp.id}" data-cred-id="${c.id}" class="touch-target inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg font-semibold text-xs transition">
                  ${ICONS.eye}
                  <span>Comprobante</span>
                </button>
              ` : `
                <span class="text-xs text-slate-600">Sin archivo</span>
              `}
            </div>
          </div>
        `;
      }).join('');

      return `
        <article class="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between space-y-4">
          <!-- Cabecera de Identidad del Empleado -->
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-3 overflow-hidden">
              <div class="w-11 h-11 rounded-lg bg-blue-700 flex items-center justify-center text-white font-bold text-sm shrink-0">
                ${initials}
              </div>
              <div class="truncate">
                <h2 class="text-base font-bold text-slate-900 leading-tight truncate">
                  ${emp.isDemo ? '<span class="text-xs font-bold text-amber-800 mr-1">[DEMO]</span>' : ''}${Sanitizer.escapeHTML(emp.firstName + ' ' + emp.lastName)}
                </h2>
                <p class="text-xs font-semibold text-blue-700 truncate mt-0.5">${Sanitizer.escapeHTML(emp.role)}</p>
              </div>
            </div>

            <!-- Botones de Acción de Ficha -->
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-action="open-modal-edit-employee" data-id="${emp.id}" class="touch-target inline-flex items-center justify-center p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition" aria-label="Editar legajo de ${Sanitizer.escapeHTML(emp.firstName + ' ' + emp.lastName)}" title="Editar Legajo">
                ${ICONS.edit}
              </button>
              <button type="button" data-action="delete-employee" data-id="${emp.id}" class="touch-target inline-flex items-center justify-center p-2 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition" aria-label="Dar de baja a ${Sanitizer.escapeHTML(emp.firstName + ' ' + emp.lastName)}" title="Dar de Baja">
                ${ICONS.trash}
              </button>
            </div>
          </div>

          <!-- Datos Personales y Contacto (jerarquía plana con divisor) -->
          <dl class="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <dt class="text-xs uppercase font-semibold text-slate-600 tracking-wider">DNI</dt>
              <dd class="font-bold text-slate-900 tabular-nums">${Sanitizer.escapeHTML(emp.dni)}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase font-semibold text-slate-600 tracking-wider">Área / Sector</dt>
              <dd class="font-medium text-slate-800 truncate">${Sanitizer.escapeHTML(emp.department || 'Planta')}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase font-semibold text-slate-600 tracking-wider">Contacto</dt>
              <dd class="font-medium text-slate-800 truncate">${Sanitizer.escapeHTML(emp.phone || emp.email || 'Sin contacto')}</dd>
            </div>
            <div>
              <dt class="text-xs uppercase font-semibold text-slate-600 tracking-wider">Fecha Ingreso</dt>
              <dd class="font-medium text-slate-800 tabular-nums">${emp.hireDate ? new Date(emp.hireDate + 'T00:00:00').toLocaleDateString('es-AR') : '-'}</dd>
            </div>
          </dl>

          <!-- Sección: Habilidades y Oficios -->
          <div class="pt-3 border-t border-slate-200 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
                ${ICONS.target}
                <span>Habilidades (${(emp.skills || []).length})</span>
              </h3>
              <button type="button" data-action="open-modal-add-skill" data-id="${emp.id}" class="touch-target px-2 py-1 text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline transition">
                + Sumar Skill
              </button>
            </div>
            <div class="flex flex-wrap gap-1.5">
              ${skillsHtml || '<span class="text-xs text-slate-600 italic py-1">Sin habilidades registradas</span>'}
            </div>
          </div>

          <!-- Sección: Habilitaciones y Carnets Normados -->
          <div class="pt-3 border-t border-slate-200 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <h3 class="text-xs font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider">
                ${ICONS.idCard}
                <span>Habilitaciones (${(emp.credentials || []).length})</span>
              </h3>
              <button type="button" data-action="open-modal-add-cred" data-id="${emp.id}" class="touch-target px-2 py-1 text-xs font-bold text-blue-700 hover:text-blue-900 hover:underline transition">
                + Cargar Carnet
              </button>
            </div>
            <div class="divide-y divide-slate-100">
              ${credsHtml || '<p class="text-xs text-slate-600 italic py-1">Sin carnets asociados</p>'}
            </div>
          </div>
        </article>
      `;
    }).join('');

    const emptyStateHtml = `
      <div class="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4">
        <div class="w-12 h-12 rounded-lg bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">${ICONS.usersLg}</div>
        <div class="space-y-1">
          <h2 class="text-lg font-bold text-slate-900">No hay colaboradores registrados</h2>
          <p class="text-xs text-slate-600 max-w-md mx-auto">Incorpore el primer colaborador de su empresa o restaure los datos de demostración para explorar el sistema.</p>
        </div>
        <div class="flex flex-wrap justify-center gap-2">
          <button type="button" data-action="open-modal-new-employee" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
            ${ICONS.plus}
            <span>Nuevo Colaborador</span>
          </button>
          <button type="button" data-action="restore-demo" class="touch-target px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg">
            Restaurar Datos Demo
          </button>
        </div>
      </div>
    `;

    return `
      <div class="space-y-6">
        <div class="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Legajos del Personal</h1>
            <p class="text-xs text-slate-600 mt-0.5">Nómina operativa de la empresa. Gestione habilidades, carnets y documentos respaldatorios.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-action="export-employees-csv" class="touch-target px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition">
              ${ICONS.download}
              <span>Exportar Nómina CSV</span>
            </button>
            <button type="button" data-action="open-modal-new-employee" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition">
              ${ICONS.plus}
              <span>Nuevo Colaborador</span>
            </button>
          </div>
        </div>

        ${employees.length > 0 ? `
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            ${employeeCards}
          </div>
        ` : emptyStateHtml}
      </div>
    `;
  }

  renderSkillsHunterTab() {
    return `
      <div class="space-y-6">
        <div>
          <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Buscador de Talento Interno y Matriz de Skills</h1>
          <p class="text-xs text-slate-600 mt-0.5">Localice colaboradores con habilidades específicas de oficios previos o del puesto actual para reasignaciones.</p>
        </div>

        <div class="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label for="hunter-free-text" class="block text-xs font-semibold text-slate-700 mb-1">Buscar Habilidad o Palabra Clave</label>
              <input type="text" id="hunter-free-text" placeholder="Ej: Soldadura / BPM / Excel / Camión..." class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
            </div>
            <div>
              <label for="hunter-source-filter" class="block text-xs font-semibold text-slate-700 mb-1">Origen de la Habilidad</label>
              <select id="hunter-source-filter" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                <option value="ALL">Todas las fuentes</option>
                <option value="PREVIOUS_ONLY">Solo Experiencia Previa Oculta</option>
                <option value="CURRENT_ONLY">Solo Puesto Actual</option>
              </select>
            </div>
            <div>
              <label for="hunter-level-filter" class="block text-xs font-semibold text-slate-700 mb-1">Nivel Mínimo Requerido</label>
              <select id="hunter-level-filter" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                <option value="1">1 - Cualquier Nivel</option>
                <option value="2">2 - Intermedio o Superior</option>
                <option value="3">3 - Avanzado o Superior</option>
                <option value="4">4 - Solo Expertos</option>
              </select>
            </div>
          </div>
        </div>

        <div id="hunter-results" class="grid grid-cols-1 md:grid-cols-2 gap-4"></div>
      </div>
    `;
  }

  renderTrainingTab() {
    const courses = store.getCourses();

    const courseCards = courses.map(course => {
      const cat = TRAINING_CATEGORIES[course.category] || { label: 'General', color: 'bg-slate-200 text-slate-800' };
      const isCompleted = course.status === 'COMPLETED';

      const participantsHtml = (course.participants || []).map(p => `
        <div class="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
          <div>
            <p class="font-semibold text-slate-900">${Sanitizer.escapeHTML(p.employeeName)}</p>
            <p class="text-slate-600 text-xs">
              ${p.signedAt ? `Firmado: ${new Date(p.signedAt).toLocaleDateString('es-AR')}` : 'Pendiente de firma'}
              ${p.score !== null && p.score !== undefined ? ` | Nota: ${p.score}` : ''}
              ${p.signature && p.passed ? ' | Aprobado' : ''}
            </p>
          </div>
          <div class="flex items-center gap-2">
            ${p.signature ? `
              <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">Firmado</span>
              <img src="${Sanitizer.sanitizeURL(p.signature)}" alt="Firma de ${Sanitizer.escapeHTML(p.employeeName)}" class="h-7 max-w-[80px] border border-slate-300 rounded bg-white">
            ` : `
              <button type="button" data-action="open-modal-sign-course" data-course-id="${course.id}" data-participant-id="${p.employeeId}" class="touch-target px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5">
                ${ICONS.pen}
                <span>Tomar Firma</span>
              </button>
            `}
          </div>
        </div>
      `).join('');

      return `
        <article class="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div class="flex flex-wrap justify-between items-start gap-2">
            <div class="space-y-1">
              <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${cat.color}">${Sanitizer.escapeHTML(cat.label)}</span>
              <h2 class="text-lg font-bold text-slate-900">
                ${course.isDemo ? '<span class="text-xs font-bold text-amber-800 mr-1">[DEMO]</span>' : ''}${Sanitizer.escapeHTML(course.title)}
              </h2>
              <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(course.date)} | ${course.durationHours} horas | Docente: ${Sanitizer.escapeHTML(course.instructorName)}</p>
            </div>
            <div>
              ${isCompleted ? `
                <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">COMPLETADO</span>
              ` : `
                <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-950 border border-amber-300">EN CURSO</span>
              `}
            </div>
          </div>

          <p class="text-xs text-slate-700">${Sanitizer.escapeHTML(course.description || 'Sin descripción')}</p>

          <div class="pt-3 border-t border-slate-200 space-y-2">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <h3 class="text-xs font-bold uppercase tracking-wider text-slate-700">Acta de Asistencia (${(course.participants || []).length} Convocados)</h3>
              <button type="button" data-action="export-course-csv" data-id="${course.id}" class="touch-target px-2.5 py-1 text-xs text-blue-700 hover:underline font-semibold inline-flex items-center gap-1">
                ${ICONS.download}
                <span>Exportar Acta CSV</span>
              </button>
            </div>
            <div class="divide-y divide-slate-100">${participantsHtml || '<p class="text-xs text-slate-600 py-2">Sin participantes asignados</p>'}</div>
          </div>

          <div class="pt-3 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3">
            <div class="text-xs">
              <span class="text-slate-600">Firma Docente:</span>
              ${course.instructorSignature ? `
                <span class="font-bold text-emerald-800 ml-1">Sellada</span>
                <span class="text-xs font-mono text-slate-600 block break-all">${Sanitizer.escapeHTML(course.instructorSignatureHash || '')}</span>
              ` : `
                <span class="font-semibold text-amber-800 ml-1">Pendiente</span>
              `}
            </div>
            <div class="flex flex-wrap gap-2">
              ${!course.instructorSignature ? `
                <button type="button" data-action="open-modal-sign-course" data-course-id="${course.id}" data-is-instructor="true" class="touch-target px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5">
                  ${ICONS.pen}
                  <span>Firmar como Docente</span>
                </button>
              ` : ''}
              ${!isCompleted ? `
                <button type="button" data-action="complete-course" data-id="${course.id}" class="touch-target px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold">
                  Cerrar y Acreditar en Legajos
                </button>
              ` : ''}
            </div>
          </div>
        </article>
      `;
    }).join('');

    const emptyCoursesHtml = `
      <div class="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-4">
        <div class="w-12 h-12 rounded-lg bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">${ICONS.graduationLg}</div>
        <div class="space-y-1">
          <h2 class="text-lg font-bold text-slate-900">No hay capacitaciones programadas</h2>
          <p class="text-xs text-slate-600 max-w-md mx-auto">Programe un curso para convocar participantes y registrar actas con firma electrónica.</p>
        </div>
        <button type="button" data-action="open-modal-new-course" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
          ${ICONS.plus}
          <span>Programar Capacitación</span>
        </button>
      </div>
    `;

    return `
      <div class="space-y-6">
        <div class="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Agenda de Capacitaciones y Actas Digitales</h1>
            <p class="text-xs text-slate-600 mt-0.5">Gestión de cursos obligatorios (BPM, Seguridad, Manejo Defensivo) con actas firmadas en pantalla.</p>
          </div>
          <button type="button" data-action="open-modal-new-course" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
            ${ICONS.plus}
            <span>Programar Capacitación</span>
          </button>
        </div>

        ${courses.length > 0 ? `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            ${courseCards}
          </div>
        ` : emptyCoursesHtml}
      </div>
    `;
  }

  renderEppTab() {
    const deliveries = store.getEppDeliveries();
    const employees = store.getEmployees();
    const posReqs = store.getPositionRequirements();

    const totalDeliveries = deliveries.length;
    const eppAlerts = EppEngine.scanEppAlerts(deliveries, employees);
    const criticalEpp = eppAlerts.filter(a => a.status.code === 'EXPIRED' || a.status.code === 'URGENT').length;
    const warningEpp = eppAlerts.filter(a => a.status.code === 'WARNING_HIGH' || a.status.code === 'WARNING_MEDIUM').length;

    const employeeDotations = employees.map(emp => {
      const evalStatus = EppEngine.evaluateEmployeeEppStatus(emp, deliveries, posReqs);
      return { emp, evalStatus };
    });

    const deliveriesRows = deliveries.map(del => {
      const evalRes = del.expirationDate ? ExpirationEngine.evaluateDate(del.expirationDate) : null;
      const statusBadge = evalRes ? `
        <span class="${evalRes.status.badgeClass}">
          ${Sanitizer.escapeHTML(evalRes.status.label)}
        </span>
      ` : '<span class="px-2 py-0.5 rounded-full text-xs bg-slate-200 text-slate-800">Sin vencimiento</span>';

      const needsRenewal = evalRes && (evalRes.status.code === 'EXPIRED' || evalRes.status.code === 'URGENT' || evalRes.status.code === 'WARNING_HIGH');

      return `
        <tr class="border-b border-slate-100 hover:bg-slate-50 transition">
          <td class="py-3 px-4">
            <p class="font-bold text-slate-900 text-sm">${del.isDemo ? '<span class="text-xs font-bold text-amber-800 mr-1">[DEMO]</span>' : ''}${Sanitizer.escapeHTML(del.employeeName)}</p>
            <p class="text-xs text-slate-600 tabular-nums">DNI: ${Sanitizer.escapeHTML(del.dni || '')}</p>
          </td>
          <td class="py-3 px-4 text-xs font-medium text-slate-800">
            ${Sanitizer.escapeHTML(del.eppName)}
            <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(del.brandModel || '')} (x${del.quantity || 1})</p>
          </td>
          <td class="py-3 px-4 text-xs font-semibold text-slate-700">
            ${Sanitizer.escapeHTML(del.standard || 'Sello S / IRAM')}
          </td>
          <td class="py-3 px-4 text-xs text-slate-700 tabular-nums">${Sanitizer.escapeHTML(del.deliveryDate)}</td>
          <td class="py-3 px-4 text-xs font-semibold">
            ${statusBadge}
            ${evalRes ? `<p class="text-xs text-slate-600 mt-1 tabular-nums">${evalRes.formattedDate} (${evalRes.daysRemaining}d)</p>` : ''}
          </td>
          <td class="py-3 px-4 text-xs">
            ${del.signature ? `
              <div class="flex items-center gap-1.5">
                <img src="${Sanitizer.sanitizeURL(del.signature)}" alt="Firma de recepción" class="h-6 max-w-[80px] border border-slate-300 rounded bg-white">
                <span class="text-xs text-emerald-800 font-bold">Conforme</span>
              </div>
            ` : '<span class="text-xs text-amber-800 font-semibold">Pendiente</span>'}
          </td>
          <td class="py-3 px-4 text-right">
            <div class="flex items-center justify-end gap-1.5">
              ${needsRenewal ? `
                <button type="button" data-action="send-whatsapp-alert" data-emp-id="${del.employeeId}" data-cred-id="${del.id}" class="touch-target inline-flex items-center justify-center p-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg transition shrink-0" aria-label="Avisar recambio de EPP por WhatsApp a ${Sanitizer.escapeHTML(del.employeeName)}" title="Avisar por WhatsApp">
                  ${WHATSAPP_ICON_SVG}
                </button>
              ` : ''}
              <button type="button" data-action="delete-epp-delivery" data-id="${del.id}" class="touch-target inline-flex items-center justify-center p-2 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition" aria-label="Anular entrega de EPP" title="Anular Registro">
                ${ICONS.trash}
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="space-y-6">
        <div class="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Entrega y Control de EPP</h1>
            <p class="text-xs text-slate-600 mt-0.5">Marco normativo: Res. SRT 299/11. Constancias digitales con certificaciones IRAM / Sello S y semáforo de recambio.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-action="export-srt299-csv" class="touch-target px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              ${ICONS.download}
              <span>Planilla SRT 299/11 CSV</span>
            </button>
            <button type="button" data-action="open-modal-new-epp" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5">
              ${ICONS.plus}
              <span>Registrar Entrega de EPP</span>
            </button>
          </div>
        </div>

        <!-- Tarjetas KPI -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">${ICONS.shieldLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Entregas Activas en Planta</p>
              <p class="text-2xl font-bold text-slate-900 tabular-nums">${totalDeliveries}</p>
            </div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-red-100 text-red-800 flex items-center justify-center shrink-0">${ICONS.alertTriangleLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Recambios Vencidos o Críticos (&lt; 7d)</p>
              <p class="text-2xl font-bold text-red-700 tabular-nums">${criticalEpp}</p>
            </div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">${ICONS.clockLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Por Vencer en 30 Días</p>
              <p class="text-2xl font-bold text-amber-800 tabular-nums">${warningEpp}</p>
            </div>
          </div>
        </div>

        <!-- Tabla Oficial SRT 299/11 -->
        <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div class="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-2">
            <h2 class="text-lg font-bold text-slate-900">Libro Digital de Entregas Individuales de EPP</h2>
            <span class="text-xs text-slate-600">${totalDeliveries} registros</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="bg-slate-100 border-b border-slate-200 text-slate-700 uppercase tracking-wider text-xs">
                  <th class="py-3 px-4 font-bold">Colaborador</th>
                  <th class="py-3 px-4 font-bold">Elemento de Protección</th>
                  <th class="py-3 px-4 font-bold">Certificación</th>
                  <th class="py-3 px-4 font-bold">Fecha Entrega</th>
                  <th class="py-3 px-4 font-bold">Estado Recambio</th>
                  <th class="py-3 px-4 font-bold">Firma Recepción</th>
                  <th class="py-3 px-4 font-bold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                ${deliveriesRows || '<tr><td colspan="7" class="p-8 text-center text-slate-600">No hay entregas de EPP registradas aún. Utilice "Registrar Entrega de EPP" para emitir la primera constancia.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Auditoría de Dotación por Colaborador (jerarquía plana) -->
        <div class="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 class="text-lg font-bold text-slate-900">Auditoría de Dotación Obligatoria según Puesto</h2>
            <p class="text-xs text-slate-600">Verifica si el personal cuenta con todos los EPP mandatorios para su puesto operativo.</p>
          </div>
          ${employeeDotations.length > 0 ? `
            <div class="divide-y divide-slate-200">
              ${employeeDotations.map(({ emp, evalStatus }) => `
                <div class="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div class="flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h3 class="font-bold text-sm text-slate-900">${Sanitizer.escapeHTML(emp.firstName + ' ' + emp.lastName)}</h3>
                      <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(emp.role)}</p>
                    </div>
                    <span class="px-2.5 py-1 rounded-full text-xs font-bold ${evalStatus.complianceRate === 100 ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-red-100 text-red-900 border border-red-300'}">
                      ${evalStatus.complianceRate}% Cobertura
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-xs font-semibold text-slate-700 mr-1">Kit Obligatorio:</span>
                    ${evalStatus.fulfilled.map(f => `
                      <span class="px-2 py-0.5 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300 inline-flex items-center gap-1">
                        ${ICONS.check}
                        <span>${Sanitizer.escapeHTML(f.name)} (Al día)</span>
                      </span>
                    `).join('')}
                    ${evalStatus.missing.map(m => `
                      <span class="px-2 py-0.5 rounded-lg text-xs font-semibold bg-red-100 text-red-900 border border-red-300 inline-flex items-center gap-1">
                        ${ICONS.alertTriangle}
                        <span>${Sanitizer.escapeHTML(m.name)} (Faltante)</span>
                      </span>
                    `).join('')}
                    ${evalStatus.expired.map(x => `
                      <span class="px-2 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-950 border border-amber-300 inline-flex items-center gap-1">
                        ${ICONS.clock}
                        <span>${Sanitizer.escapeHTML(x.name)} (Vencido)</span>
                      </span>
                    `).join('')}
                    ${(evalStatus.fulfilled.length === 0 && evalStatus.missing.length === 0 && evalStatus.expired.length === 0) ? '<span class="text-xs text-slate-600">Sin requisitos específicos definidos para este puesto.</span>' : ''}
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="p-6 text-center text-xs text-slate-600 border-t border-slate-200 space-y-2">
              <p>No hay colaboradores activos para auditar dotación de EPP.</p>
              <button type="button" data-action="open-modal-new-employee" class="touch-target px-3 py-1.5 bg-blue-700 text-white rounded-lg font-semibold">Dar de alta colaborador</button>
            </div>
          `}
        </div>
      </div>
    `;
  }

  renderLeavesTab() {
    const leaves = store.getLeaves();
    const employees = store.getEmployees();
    const currentYear = new Date().getFullYear();

    const pendingLeaves = leaves.filter(l => l.status === 'PENDING');
    const approvedLeaves = leaves.filter(l => l.status === 'APPROVED');

    const employeeBalances = employees.map(emp => {
      const balance = LeaveEngine.calculateVacationBalance(emp, leaves, currentYear);
      return { emp, balance };
    });

    const rowsHtml = leaves.map(leave => {
      const typeInfo = LEAVE_TYPES[leave.type] || { label: leave.type };
      const statusInfo = LEAVE_STATUS[leave.status] || { label: leave.status, badgeClass: 'bg-slate-200 text-slate-800' };

      return `
        <tr class="border-b border-slate-100 hover:bg-slate-50 transition">
          <td class="py-3 px-4">
            <p class="font-bold text-slate-900">${leave.isDemo ? '<span class="text-xs font-bold text-amber-800 mr-1">[DEMO]</span>' : ''}${Sanitizer.escapeHTML(leave.employeeName)}</p>
            <p class="text-xs text-slate-600 tabular-nums">Solicitado: ${new Date(leave.requestedAt).toLocaleDateString('es-AR')}</p>
          </td>
          <td class="py-3 px-4 font-medium text-slate-800">
            ${Sanitizer.escapeHTML(typeInfo.label)}
          </td>
          <td class="py-3 px-4 text-slate-700 font-medium tabular-nums">
            ${Sanitizer.escapeHTML(leave.startDate)} al ${Sanitizer.escapeHTML(leave.endDate)}
          </td>
          <td class="py-3 px-4 font-bold text-slate-900 tabular-nums">
            ${leave.days} días
          </td>
          <td class="py-3 px-4">
            <span class="px-2.5 py-1 rounded-full text-xs font-bold ${statusInfo.badgeClass}">
              ${Sanitizer.escapeHTML(statusInfo.label)}
            </span>
            ${leave.reviewNotes ? `<p class="text-xs text-slate-600 mt-1">${Sanitizer.escapeHTML(leave.reviewNotes)}</p>` : ''}
          </td>
          <td class="py-3 px-4">
            ${leave.certificateUrl ? `
              <button type="button" data-action="view-document" data-doc-url="${Sanitizer.sanitizeURL(leave.certificateUrl)}" data-doc-title="Certificado Médico - ${Sanitizer.escapeHTML(leave.employeeName)}" class="touch-target px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-xs font-bold transition inline-flex items-center gap-1">
                ${ICONS.eye}
                <span>Ver Certificado</span>
              </button>
            ` : `
              <span class="text-xs text-slate-600">Sin comprobante</span>
            `}
          </td>
          <td class="py-3 px-4 text-right">
            <div class="flex items-center justify-end gap-1.5">
              ${leave.status === 'PENDING' ? `
                <button type="button" data-action="approve-leave" data-id="${leave.id}" class="touch-target px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold transition inline-flex items-center gap-1" title="Aprobar Solicitud">
                  ${ICONS.check}
                  <span>Aprobar</span>
                </button>
                <button type="button" data-action="reject-leave" data-id="${leave.id}" class="touch-target inline-flex items-center justify-center px-2.5 py-1.5 bg-red-100 hover:bg-red-200 text-red-900 border border-red-300 rounded-lg text-xs font-semibold transition" aria-label="Rechazar solicitud de ${Sanitizer.escapeHTML(leave.employeeName)}" title="Rechazar">
                  ${ICONS.x}
                </button>
              ` : `
                <button type="button" data-action="delete-leave" data-id="${leave.id}" class="touch-target inline-flex items-center justify-center p-2 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition" aria-label="Eliminar registro de licencia" title="Eliminar registro">
                  ${ICONS.trash}
                </button>
              `}
            </div>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="space-y-6">
        <div class="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Vacaciones, Licencias y Ausentismo</h1>
            <p class="text-xs text-slate-600 mt-0.5">Marco legal: LCT 20.744 (Art. 150 y Art. 208). Saldos por antigüedad, licencias médicas con certificado y aprobación.</p>
          </div>
          <button type="button" data-action="open-modal-request-leave" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 transition">
            ${ICONS.plus}
            <span>Solicitar / Cargar Licencia</span>
          </button>
        </div>

        <!-- KPIs Ausentismo -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">${ICONS.clockLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Solicitudes Pendientes</p>
              <p class="text-2xl font-bold text-amber-800 tabular-nums">${pendingLeaves.length}</p>
            </div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">${ICONS.calendarLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Licencias Aprobadas</p>
              <p class="text-2xl font-bold text-emerald-700 tabular-nums">${approvedLeaves.length}</p>
            </div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">${ICONS.calendarLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Período Vacacional Activo</p>
              <p class="text-2xl font-bold text-blue-700 tabular-nums">${currentYear}</p>
            </div>
          </div>
        </div>

        <!-- Saldos Normativos de Vacaciones por Colaborador (jerarquía plana) -->
        <div class="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 class="text-lg font-bold text-slate-900">Saldos de Vacaciones Ordinarias ${currentYear} (Art. 150 LCT)</h2>
            <p class="text-xs text-slate-600">Cálculo legal automático de días corridos correspondientes según antigüedad al 31 de diciembre.</p>
          </div>
          ${employeeBalances.length > 0 ? `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs border-collapse">
                <thead>
                  <tr class="border-b border-slate-200 text-slate-700 uppercase">
                    <th class="py-2.5 px-3 font-bold">Colaborador</th>
                    <th class="py-2.5 px-3 font-bold">Ingreso y Antigüedad</th>
                    <th class="py-2.5 px-3 font-bold text-right">Asignados</th>
                    <th class="py-2.5 px-3 font-bold text-right">Gozados</th>
                    <th class="py-2.5 px-3 font-bold text-right">Saldo Restante</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${employeeBalances.map(({ emp, balance }) => `
                    <tr>
                      <td class="py-3 px-3">
                        <p class="font-bold text-slate-900">${Sanitizer.escapeHTML(emp.firstName + ' ' + emp.lastName)}</p>
                        <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(emp.role)}</p>
                      </td>
                      <td class="py-3 px-3 text-slate-700 tabular-nums">${Sanitizer.escapeHTML(emp.hireDate)} (${balance.yearsOfSeniority} años)</td>
                      <td class="py-3 px-3 text-right font-semibold text-slate-900 tabular-nums">${balance.totalEntitledDays} d.</td>
                      <td class="py-3 px-3 text-right font-semibold text-emerald-700 tabular-nums">${balance.takenDays} d.</td>
                      <td class="py-3 px-3 text-right">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums ${balance.remainingDays > 0 ? 'bg-blue-100 text-blue-900' : 'bg-slate-200 text-slate-800'}">
                          ${balance.remainingDays} d.
                        </span>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div class="p-6 text-center text-xs text-slate-600 border-t border-slate-200 space-y-2">
              <p>No hay colaboradores activos para calcular saldos vacacionales.</p>
              <button type="button" data-action="open-modal-new-employee" class="touch-target px-3 py-1.5 bg-blue-700 text-white rounded-lg font-semibold">Dar de alta colaborador</button>
            </div>
          `}
        </div>

        <!-- Tabla de Solicitudes y Registro de Licencias -->
        <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div class="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-2">
            <h2 class="text-lg font-bold text-slate-900">Historial y Solicitudes de Licencias</h2>
            <span class="text-xs text-slate-600">${leaves.length} registros</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead>
                <tr class="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase">
                  <th class="py-3 px-4 font-bold">Colaborador</th>
                  <th class="py-3 px-4 font-bold">Tipo de Licencia</th>
                  <th class="py-3 px-4 font-bold">Fechas</th>
                  <th class="py-3 px-4 font-bold">Días</th>
                  <th class="py-3 px-4 font-bold">Estado</th>
                  <th class="py-3 px-4 font-bold">Certificado</th>
                  <th class="py-3 px-4 font-bold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml || '<tr><td colspan="7" class="p-8 text-center text-slate-600">No hay licencias ni ausencias registradas.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // --- Módulo Liquidación de Sueldos & Recibos Digitales (LCT 20.744 & Res. 346/2019) ---
  renderPayrollTab() {
    const payrolls = store.getPayrolls();
    const latestPayroll = payrolls[0] || null;

    const totalBruto = latestPayroll ? latestPayroll.totalBruto : 0;
    const totalDescuentos = latestPayroll ? latestPayroll.totalDescuentos : 0;
    const totalPatronales = latestPayroll ? latestPayroll.totalContribucionesPatronales : 0;
    const totalNeto = latestPayroll ? latestPayroll.totalNeto : 0;

    const allPayslips = store.getPayslips();
    const totalPayslips = allPayslips.length;
    const signedCount = allPayslips.filter(ps => ps.status === 'SIGNED').length;
    const pendingSignatureCount = totalPayslips - signedCount;

    return `
      <div class="space-y-6">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Liquidación de Sueldos y Recibos Digitales</h1>
            <p class="text-xs text-slate-600 mt-0.5">Marco legal: LCT 20.744 y Res. MTEySS 346/2019. Motor multiconvenio (Comercio, Camioneros, Alimentación, UOCRA, UOM) y LSD ARCA.</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" data-action="open-modal-cct-config" class="touch-target px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg border border-slate-300 inline-flex items-center gap-1.5 transition">
              ${ICONS.settings}
              <span>Configurar Convenios (CCT)</span>
            </button>
            <button type="button" data-action="export-lsd-txt" class="touch-target px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition">
              ${ICONS.fileText}
              <span>Exportar LSD ARCA (TXT)</span>
            </button>
            <button type="button" data-action="open-modal-new-payroll" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition">
              ${ICONS.play}
              <span>Nueva Corrida de Liquidación</span>
            </button>
          </div>
        </div>

        <!-- Tarjetas Métricas KPI del Período Activo -->
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">${ICONS.banknoteLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Total Bruto Liquidado</p>
              <p class="text-xl font-bold text-slate-900 tabular-nums">$${totalBruto.toLocaleString('es-AR')}</p>
            </div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">${ICONS.trendingDownLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Retenciones Ley (SIPA/OS)</p>
              <p class="text-xl font-bold text-amber-800 tabular-nums">$${totalDescuentos.toLocaleString('es-AR')}</p>
            </div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">${ICONS.buildingLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Contribuciones F.931 (Patronal)</p>
              <p class="text-xl font-bold text-teal-800 tabular-nums">$${totalPatronales.toLocaleString('es-AR')}</p>
            </div>
          </div>
          <div class="bg-white p-4 rounded-xl border border-slate-200 flex items-center gap-4">
            <div class="w-11 h-11 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">${ICONS.banknoteLg}</div>
            <div>
              <p class="text-xs text-slate-600 font-semibold">Total Neto a Pagar (Bancos)</p>
              <p class="text-xl font-bold text-emerald-700 tabular-nums">$${totalNeto.toLocaleString('es-AR')}</p>
            </div>
          </div>
        </div>

        <!-- Banner de Estado de Firmas Digitales de Recibos -->
        <div class="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">${ICONS.pen}</div>
            <div>
              <h2 class="font-bold text-sm text-slate-900">Estado de Recepción y Conformidad de Recibos (Res. MTEySS 346/2019)</h2>
              <p class="text-slate-600">Firmas electrónicas con estampado de hash SHA-256 y marca de tiempo UTC (modo local; IP registrada solo cuando proviene de servidor).</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-1 rounded-full font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
              ${signedCount} Firmados
            </span>
            <span class="px-2.5 py-1 rounded-full font-bold bg-amber-100 text-amber-950 border border-amber-300">
              ${pendingSignatureCount} Pendientes de Firma
            </span>
          </div>
        </div>

        <!-- Lotes de Liquidación Registrados -->
        <div class="space-y-4">
          ${payrolls.length > 0 ? payrolls.map(p => `
            <div class="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div class="p-4 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-3">
                  <span class="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-100 text-blue-900">${Sanitizer.escapeHTML(p.periodType)}</span>
                  <div>
                    <h2 class="font-bold text-base text-slate-900">${p.isDemo ? '<span class="text-xs font-bold text-amber-800 mr-1">[DEMO]</span>' : ''}Período: ${Sanitizer.escapeHTML(p.periodStr)}</h2>
                    <p class="text-xs text-slate-600">Acreditación Bancaria Art. 124 LCT: ${Sanitizer.escapeHTML(p.bankPaymentDate || 'N/A')} | Sello Emisor: ${Sanitizer.escapeHTML(p.sealedBy || 'RRHH')}</p>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs text-slate-700 mr-2 tabular-nums">Neto Lote: <strong class="text-slate-900">$${p.totalNeto.toLocaleString('es-AR')}</strong></span>
                  <button type="button" data-action="export-lsd-txt" data-id="${p.id}" class="touch-target px-3 py-1.5 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 border border-emerald-300 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5">
                    ${ICONS.fileText}
                    <span>TXT ARCA</span>
                  </button>
                  <button type="button" data-action="delete-payroll" data-id="${p.id}" class="touch-target inline-flex items-center justify-center p-2 text-slate-600 hover:text-red-700 rounded-lg hover:bg-red-50 transition" aria-label="Eliminar lote de liquidación ${Sanitizer.escapeHTML(p.periodStr)}" title="Eliminar Lote">
                    ${ICONS.trash}
                  </button>
                </div>
              </div>

              <!-- Tabla de Recibos del Lote -->
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-700">
                  <thead class="bg-slate-50 text-xs uppercase tracking-wider text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th class="p-3">Colaborador</th>
                      <th class="p-3">Convenio (CCT)</th>
                      <th class="p-3 text-right">Bruto</th>
                      <th class="p-3 text-right">Retenciones</th>
                      <th class="p-3 text-right">Neto a Cobrar</th>
                      <th class="p-3">Estado Firma</th>
                      <th class="p-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    ${(p.payslips || []).map(ps => `
                      <tr class="hover:bg-slate-50 transition">
                        <td class="p-3">
                          <p class="font-bold text-slate-900">${Sanitizer.escapeHTML(ps.employeeName)}</p>
                          <p class="text-xs text-slate-600 tabular-nums">CUIL: ${Sanitizer.escapeHTML(ps.cuil)}</p>
                        </td>
                        <td class="p-3">
                          <p class="font-medium text-slate-800">${Sanitizer.escapeHTML(ps.cctName)}</p>
                          <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(ps.cctCategory)}</p>
                        </td>
                        <td class="p-3 text-right font-medium text-slate-800 tabular-nums">$${ps.totalBruto.toLocaleString('es-AR')}</td>
                        <td class="p-3 text-right font-medium text-amber-800 tabular-nums">-$${ps.totalDescuentos.toLocaleString('es-AR')}</td>
                        <td class="p-3 text-right font-bold text-emerald-700 text-sm tabular-nums">$${ps.totalNeto.toLocaleString('es-AR')}</td>
                        <td class="p-3">
                          ${ps.status === 'SIGNED' ? `
                            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 inline-block">
                              Firmado Conforme
                            </span>
                            <span class="text-xs text-slate-600 block mt-1 tabular-nums">${new Date(ps.signedAt).toLocaleDateString('es-AR')}</span>
                          ` : `
                            <span class="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-950 border border-amber-300 inline-block">
                              Pendiente de Firma
                            </span>
                          `}
                        </td>
                        <td class="p-3 text-right">
                          <div class="flex items-center justify-end gap-1.5">
                            <button type="button" data-action="open-modal-view-payslip" data-id="${ps.id}" class="touch-target px-2.5 py-1.5 bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-bold transition inline-flex items-center gap-1">
                              ${ICONS.eye}
                              <span>Ver Recibo</span>
                            </button>
                            <button type="button" data-action="dispatch-payslip-wa" data-id="${ps.id}" class="touch-target inline-flex items-center justify-center p-2 bg-emerald-100 text-emerald-900 hover:bg-emerald-200 border border-emerald-300 rounded-lg text-xs font-bold transition" aria-label="Avisar recibo por WhatsApp a ${Sanitizer.escapeHTML(ps.employeeName)}" title="Avisar por WhatsApp">
                              ${WHATSAPP_ICON_SVG}
                            </button>
                          </div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `).join('') : `
            <div class="p-10 text-center bg-white rounded-xl border border-slate-200 space-y-3">
              <div class="w-12 h-12 rounded-lg bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">${ICONS.banknoteLg}</div>
              <h2 class="font-bold text-slate-900 text-base">No hay liquidaciones de sueldo generadas</h2>
              <p class="text-xs text-slate-600 max-w-md mx-auto">Presione "Nueva Corrida de Liquidación" para liquidar los haberes del mes bajo los 5 convenios colectivos.</p>
              <button type="button" data-action="open-modal-new-payroll" class="touch-target px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
                ${ICONS.play}
                <span>Nueva Corrida de Liquidación</span>
              </button>
            </div>
          `}
        </div>
      </div>
    `;
  }

  // Modal: Nueva Corrida de Liquidación
  renderNewPayrollRunModal(container) {
    const employees = store.getEmployees().filter(e => e.active);
    const catalog = store.getCctCatalog();
    const currentMonthStr = new Date().toISOString().slice(0, 7);

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="payroll-run-title">
        <div class="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center sticky top-0 z-10 gap-2">
            <div>
              <h2 id="payroll-run-title" class="font-bold text-base">Nueva Corrida de Liquidación de Sueldos</h2>
              <p class="text-xs text-slate-200">Cálculo legal previsional y Libro de Sueldos Digital (ARCA)</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar diálogo de liquidación">
              ${ICONS.x}
            </button>
          </div>

          <form id="payroll-run-form" class="p-5 space-y-5">
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label for="payroll-period-input" class="block text-xs font-semibold text-slate-700 mb-1">Período (AAAA-MM) *</label>
                <input id="payroll-period-input" type="month" name="period" required value="${currentMonthStr}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
              <div>
                <label for="payroll-type-select" class="block text-xs font-semibold text-slate-700 mb-1">Tipo de Liquidación *</label>
                <select id="payroll-type-select" name="periodType" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  <option value="MONTHLY" selected>Mensual Ordinaria</option>
                  <option value="BIWEEKLY_1">1ª Quincena (Jornalizados UOCRA/UOM)</option>
                  <option value="BIWEEKLY_2">2ª Quincena (Jornalizados UOCRA/UOM)</option>
                  <option value="SAC">Sueldo Anual Complementario (SAC / Aguinaldo)</option>
                  <option value="VACATION">Liquidación Anticipo de Vacaciones</option>
                </select>
              </div>
              <div>
                <label for="payroll-payment-date" class="block text-xs font-semibold text-slate-700 mb-1">Fecha Pago Bancario (Art. 124 LCT) *</label>
                <input id="payroll-payment-date" type="date" name="paymentDate" required value="${new Date().toISOString().split('T')[0]}" class="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              </div>
            </div>

            <!-- Novedades del Período por Empleado -->
            <div>
              <div class="flex flex-wrap justify-between items-center gap-2 mb-2">
                <h3 class="text-xs font-bold text-slate-800 uppercase tracking-wider">Novedades y Horas Extras de la Nómina</h3>
                <span class="text-xs text-slate-600">Se integran ausencias y vacaciones automáticamente</span>
              </div>
              <div class="border border-slate-200 rounded-xl overflow-x-auto">
                <table class="w-full text-left text-xs text-slate-700">
                  <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-600 border-b border-slate-200">
                    <tr>
                      <th class="p-2.5">Colaborador / Convenio</th>
                      <th class="p-2.5">Hs Extras 50%</th>
                      <th class="p-2.5">Hs Extras 100%</th>
                      <th class="p-2.5">No Remunerativo ($)</th>
                      <th class="p-2.5">Faltas Injustificadas</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-slate-100">
                    ${employees.length > 0 ? employees.map(e => `
                      <tr class="hover:bg-slate-50">
                        <td class="p-2.5">
                          <p class="font-bold text-slate-900">${Sanitizer.escapeHTML(e.firstName + ' ' + e.lastName)}</p>
                          <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(catalog[e.cctId]?.name || 'Comercio')}</p>
                        </td>
                        <td class="p-2.5">
                          <label for="hs50_${e.id}" class="sr-only">Horas extras 50% para ${Sanitizer.escapeHTML(e.firstName)}</label>
                          <input id="hs50_${e.id}" type="number" name="hs50_${e.id}" min="0" max="100" value="0" class="w-16 px-2 py-1.5 border border-slate-300 rounded text-center text-xs">
                        </td>
                        <td class="p-2.5">
                          <label for="hs100_${e.id}" class="sr-only">Horas extras 100% para ${Sanitizer.escapeHTML(e.firstName)}</label>
                          <input id="hs100_${e.id}" type="number" name="hs100_${e.id}" min="0" max="100" value="0" class="w-16 px-2 py-1.5 border border-slate-300 rounded text-center text-xs">
                        </td>
                        <td class="p-2.5">
                          <label for="nonTax_${e.id}" class="sr-only">No remunerativo para ${Sanitizer.escapeHTML(e.firstName)}</label>
                          <input id="nonTax_${e.id}" type="number" name="nonTax_${e.id}" min="0" step="1000" value="0" class="w-24 px-2 py-1.5 border border-slate-300 rounded text-right text-xs">
                        </td>
                        <td class="p-2.5">
                          <label for="unjustified_${e.id}" class="sr-only">Faltas injustificadas para ${Sanitizer.escapeHTML(e.firstName)}</label>
                          <input id="unjustified_${e.id}" type="number" name="unjustified_${e.id}" min="0" max="30" value="0" class="w-16 px-2 py-1.5 border border-slate-300 rounded text-center text-xs">
                        </td>
                      </tr>
                    `).join('') : '<tr><td colspan="5" class="p-4 text-center text-slate-600">No hay colaboradores activos para liquidar.</td></tr>'}
                  </tbody>
                </table>
              </div>
            </div>

            <div class="flex flex-wrap justify-end gap-3 pt-4 border-t border-slate-200">
              <button type="button" data-action="close-modal" class="touch-target px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg font-medium border border-slate-300">
                Cancelar
              </button>
              <button type="submit" ${employees.length === 0 ? 'disabled' : ''} class="touch-target px-5 py-2 text-sm bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white font-semibold rounded-lg inline-flex items-center gap-1.5">
                ${ICONS.play}
                <span>Liquidar Haberes y Emitir Lote</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    `);

    const form = document.getElementById('payroll-run-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(form);
        const period = formData.get('period');
        const periodType = formData.get('periodType');
        const paymentDate = formData.get('paymentDate');

        const novedadesMap = {};
        for (const emp of employees) {
          novedadesMap[emp.id] = {
            overtimeHours50: Number(formData.get(`hs50_${emp.id}`)) || 0,
            overtimeHours100: Number(formData.get(`hs100_${emp.id}`)) || 0,
            nonTaxableAllowance: Number(formData.get(`nonTax_${emp.id}`)) || 0,
            unjustifiedAbsenceDays: Number(formData.get(`unjustified_${emp.id}`)) || 0
          };
        }

        try {
          const run = store.runPayroll({
            period,
            periodStr: `${period} (${periodType})`,
            periodType,
            paymentDate,
            novedadesMap
          });
          Notifier.showToast(`Liquidación ${run.periodStr} procesada con éxito`, 'success');
          this.closeModal();
        } catch (err) {
          Notifier.showToast(err.message, 'error');
        }
      });
    }
  }

  // Modal: Configuración de Convenios y Escalas Paritarias (jerarquía plana, sin prompt())
  renderCctConfigModal(container) {
    const catalog = store.getCctCatalog();

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="cct-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-slate-200">
          <div class="px-5 py-4 bg-slate-900 text-white flex justify-between items-center sticky top-0 z-10 gap-2">
            <div>
              <h2 id="cct-modal-title" class="font-bold text-base">Configuración de Convenios Colectivos y Paritarias</h2>
              <p class="text-xs text-slate-200">Ajuste de escalas salariales básicas y adicionales</p>
            </div>
            <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar configuración de convenios">
              ${ICONS.x}
            </button>
          </div>

          <div class="p-5 divide-y divide-slate-200">
            ${Object.values(catalog).map(cct => `
              <section class="py-5 first:pt-0 last:pb-0 space-y-3">
                <div class="flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <h3 class="font-bold text-sm text-slate-900">${Sanitizer.escapeHTML(cct.name)}</h3>
                    <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(cct.industry)} | ${cct.rules.antiguedadPctPerYear ? `Antigüedad: ${(cct.rules.antiguedadPctPerYear * 100).toFixed(1)}% anual` : 'Régimen Fondo Cese Laboral (Ley 22.250)'}</p>
                  </div>
                  <span class="text-xs font-mono font-bold text-slate-700">${Sanitizer.escapeHTML(cct.id)}</span>
                </div>

                <div class="overflow-x-auto border border-slate-200 rounded-lg">
                  <table class="w-full text-left text-xs text-slate-700 bg-white">
                    <thead class="bg-slate-50 text-xs uppercase font-bold text-slate-600 border-b border-slate-200">
                      <tr>
                        <th class="p-2.5">Categoría</th>
                        <th class="p-2.5 text-right">Básico Mensual ($)</th>
                        <th class="p-2.5 text-right">Acción Paritaria</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      ${cct.categories.map(cat => `
                        <tr>
                          <td class="p-2.5 font-medium text-slate-900">${Sanitizer.escapeHTML(cat.label)}</td>
                          <td class="p-2.5 text-right font-bold text-slate-900 tabular-nums">$${cat.basicSalary.toLocaleString('es-AR')}</td>
                          <td class="p-2.5 text-right">
                            <button type="button" class="touch-target btn-update-salary px-3 py-1.5 text-blue-700 hover:bg-blue-50 rounded-lg font-semibold text-xs inline-flex items-center gap-1" data-cct-id="${cct.id}" data-cat-id="${cat.id}" data-cat-label="${Sanitizer.escapeHTML(cat.label)}" data-current="${cat.basicSalary}">
                              ${ICONS.edit}
                              <span>Ajustar Escala</span>
                            </button>
                          </td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </section>
            `).join('')}

            <div class="flex justify-end pt-4">
              <button type="button" data-action="close-modal" class="touch-target px-5 py-2 text-sm bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg">
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </div>
    `);

    container.querySelectorAll('.btn-update-salary').forEach(btn => {
      btn.addEventListener('click', () => {
        const cctId = btn.getAttribute('data-cct-id');
        const catId = btn.getAttribute('data-cat-id');
        const catLabel = btn.getAttribute('data-cat-label');
        const curr = btn.getAttribute('data-current');
        this.openCctSalaryModal(cctId, catId, curr, catLabel);
      });
    });
  }

  // Modal: Visor Oficial de Recibo de Sueldo (Art. 140 LCT) con Firma Digital
  renderViewPayslipModal(container, payslipId) {
    const ps = store.getPayslipById(payslipId);
    if (!ps) return;

    const company = store.getCurrentCompany() || { name: 'Empresa', cuit: '30-71458923-4', location: 'Buenos Aires' };
    const session = store.getSession();
    const canSign = (session?.role === 'EMPLOYEE' && ps.employeeId === session?.employeeId) || session?.role === 'HR_ADMIN';

    Sanitizer.renderTemplate(container, `
      <div class="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="payslip-modal-title">
        <div class="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[95vh] overflow-y-auto border border-slate-200">
          <div class="px-5 py-3 bg-slate-900 text-white flex flex-wrap justify-between items-center sticky top-0 z-10 gap-2 no-print">
            <div class="flex items-center gap-2">
              <h2 id="payslip-modal-title" class="font-bold text-sm">Recibo Oficial de Haberes (LCT Art. 140)</h2>
              <span class="px-2 py-0.5 rounded text-xs font-bold bg-blue-100 text-blue-900">${Sanitizer.escapeHTML(ps.periodStr)}</span>
            </div>
            <div class="flex items-center gap-2">
              <button type="button" data-action="print-window" class="touch-target px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5">
                ${ICONS.printer}
                <span>Imprimir</span>
              </button>
              <button type="button" data-action="close-modal" class="touch-target inline-flex items-center justify-center text-slate-200 hover:text-white rounded-lg" aria-label="Cerrar recibo de sueldo">
                ${ICONS.x}
              </button>
            </div>
          </div>

          <!-- Documento Formal del Recibo de Sueldo -->
          <div class="p-5 sm:p-8 space-y-4 text-slate-800 text-xs font-sans print:p-0">
            <!-- Encabezado de Empresa y Empleado -->
            <div class="border-b-2 border-slate-900 pb-4">
              <div class="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <p class="text-base font-bold text-slate-900 uppercase tracking-wide">${Sanitizer.escapeHTML(company.name)}</p>
                  <p class="text-slate-700 text-xs">CUIT: <strong>${Sanitizer.escapeHTML(company.cuit)}</strong> | ${Sanitizer.escapeHTML(company.location || 'Argentina')}</p>
                  <p class="text-xs text-slate-600">Acreditación Bancaria de Haberes: ${Sanitizer.escapeHTML(ps.bank)}</p>
                  <p class="text-xs text-slate-600">CBU Sueldo (Art. 124 LCT): <strong>${Sanitizer.escapeHTML(ps.cbu)}</strong> | Fecha Depósito: ${Sanitizer.escapeHTML(ps.depositDate)}</p>
                </div>
                <div class="text-right border border-slate-300 rounded-lg p-3 bg-slate-50">
                  <p class="text-xs uppercase font-bold text-slate-600">Período Liquidado</p>
                  <p class="text-sm font-bold text-blue-700">${Sanitizer.escapeHTML(ps.periodStr)}</p>
                  <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(ps.periodType)}</p>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-3 border-t border-slate-200 text-xs">
                <div>
                  <span class="text-slate-600 block text-xs uppercase font-bold">Colaborador</span>
                  <strong class="text-slate-900">${Sanitizer.escapeHTML(ps.employeeName)}</strong>
                </div>
                <div>
                  <span class="text-slate-600 block text-xs uppercase font-bold">CUIL</span>
                  <strong class="text-slate-900 tabular-nums">${Sanitizer.escapeHTML(ps.cuil)}</strong>
                </div>
                <div>
                  <span class="text-slate-600 block text-xs uppercase font-bold">Convenio / Puesto</span>
                  <strong class="text-slate-900">${Sanitizer.escapeHTML(ps.cctName)}</strong>
                </div>
                <div>
                  <span class="text-slate-600 block text-xs uppercase font-bold">Categoría</span>
                  <strong class="text-slate-900">${Sanitizer.escapeHTML(ps.cctCategory)}</strong>
                </div>
              </div>
            </div>

            <!-- Tabla de Conceptos Liquidados (con overflow-x-auto para móvil) -->
            <div class="border border-slate-300 rounded-lg overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-100 text-xs uppercase font-bold text-slate-700 border-b border-slate-300">
                  <tr>
                    <th class="p-2.5 w-16">Código</th>
                    <th class="p-2.5">Concepto</th>
                    <th class="p-2.5 text-center w-16">Unid.</th>
                    <th class="p-2.5 text-right w-24">Remun.</th>
                    <th class="p-2.5 text-right w-24">No Remun.</th>
                    <th class="p-2.5 text-right w-24">Retención</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200">
                  ${(ps.items || []).map(item => `
                    <tr>
                      <td class="p-2.5 font-mono text-xs text-slate-600">${Sanitizer.escapeHTML(item.code)}</td>
                      <td class="p-2.5 font-medium text-slate-900">${Sanitizer.escapeHTML(item.description)}</td>
                      <td class="p-2.5 text-center font-mono text-xs tabular-nums">${item.quantity || 1}</td>
                      <td class="p-2.5 text-right font-mono tabular-nums">${item.type === 'REMUNERATIVO' ? '$' + item.amount.toLocaleString('es-AR') : ''}</td>
                      <td class="p-2.5 text-right font-mono tabular-nums">${item.type === 'NO_REMUNERATIVO' ? '$' + item.amount.toLocaleString('es-AR') : ''}</td>
                      <td class="p-2.5 text-right font-mono text-amber-800 tabular-nums">${item.type === 'RETENCION' ? '$' + item.amount.toLocaleString('es-AR') : ''}</td>
                    </tr>
                  `).join('')}
                </tbody>
                <tfoot class="bg-slate-50 border-t-2 border-slate-300 font-bold text-xs">
                  <tr>
                    <td colspan="3" class="p-2.5 text-right uppercase">Subtotales:</td>
                    <td class="p-2.5 text-right font-mono tabular-nums">$${ps.totalRemunerativo.toLocaleString('es-AR')}</td>
                    <td class="p-2.5 text-right font-mono tabular-nums">$${ps.totalNoRemunerativo.toLocaleString('es-AR')}</td>
                    <td class="p-2.5 text-right font-mono text-amber-800 tabular-nums">$${ps.totalDescuentos.toLocaleString('es-AR')}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <!-- Resumen Total y Neto en Letras -->
            <div class="bg-slate-50 border border-slate-300 rounded-lg p-3.5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <p class="text-xs uppercase font-bold text-slate-600">Total Neto a Cobrar en Letras</p>
                <p class="font-bold text-slate-900 italic">${Sanitizer.escapeHTML(ps.netoInWords)}</p>
              </div>
              <div class="text-left sm:text-right">
                <p class="text-xs uppercase font-bold text-slate-600">Importe Neto</p>
                <p class="text-2xl font-bold text-emerald-700 tabular-nums">$${ps.totalNeto.toLocaleString('es-AR')}</p>
              </div>
            </div>

            <!-- Contribuciones Patronales Informativas (F.931) -->
            ${ps.employerContributions ? `
              <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <div class="flex flex-wrap justify-between font-bold text-slate-800 gap-2">
                  <span>Aportes y Contribuciones Patronales de la Empresa (F.931 ARCA / AFIP):</span>
                  <span class="tabular-nums">$${ps.employerContributions.total.toLocaleString('es-AR')}</span>
                </div>
                <p class="tabular-nums">SIPA: $${ps.employerContributions.sipaPatronal.toLocaleString('es-AR')} | PAMI: $${ps.employerContributions.inssjypPatronal.toLocaleString('es-AR')} | Asignaciones: $${ps.employerContributions.asignacionesPatronal.toLocaleString('es-AR')} | Obra Social: $${ps.employerContributions.obraSocialPatronal.toLocaleString('es-AR')} | ART: $${ps.employerContributions.artPatronal.toLocaleString('es-AR')}</p>
              </div>
            ` : ''}

            <!-- Área de Doble Firma y Conformidad Legal (jerarquía plana con divisores) -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t-2 border-slate-900">
              <!-- Sello Empleador -->
              <div class="text-center space-y-1 py-2">
                <span class="text-xs uppercase font-bold text-slate-600 block">Sello y Emisión del Empleador</span>
                <p class="text-xs font-bold text-slate-900">${Sanitizer.escapeHTML(company.name)}</p>
                <p class="text-xs text-slate-600">Emisión digital sellada conforme LCT Art. 140</p>
                <p class="text-xs font-mono text-emerald-800 font-bold">Sello Electrónico de Empresa Activo</p>
              </div>

              <!-- Firma Colaborador -->
              <div class="text-center space-y-1.5 py-2 sm:border-l sm:border-slate-200 sm:pl-6">
                <span class="text-xs uppercase font-bold text-slate-600 block">Rúbrica y Recepción del Trabajador</span>
                ${ps.status === 'SIGNED' ? `
                  <div class="flex flex-col items-center">
                    <img src="${Sanitizer.sanitizeURL(ps.signature)}" alt="Firma del colaborador" class="h-10 max-w-[150px] object-contain bg-white rounded border border-slate-200">
                    <p class="text-xs font-bold text-emerald-800 mt-1">Firma Electrónica Conforme (Art. 5 Ley 25.506)</p>
                    <p class="text-xs text-slate-600 tabular-nums">Fecha: ${new Date(ps.signedAt).toLocaleString('es-AR')} | ${ps.ipAddress ? `IP: ${Sanitizer.escapeHTML(ps.ipAddress)}` : 'Registro local (navegador)'}</p>
                    <p class="text-xs font-mono text-slate-600 truncate max-w-xs">Hash SHA-256: ${Sanitizer.escapeHTML(ps.signatureHash)}</p>
                  </div>
                ` : `
                  <div class="space-y-2 no-print">
                    <p class="text-xs text-amber-800 font-semibold">Pendiente de Firma de Conformidad</p>
                    ${canSign ? `
                      <div class="border-2 border-dashed border-slate-300 rounded-lg p-1 bg-white">
                        <canvas id="payslip-signature-canvas" width="300" height="100" aria-label="Firma táctil del recibo de sueldo" class="signature-canvas w-full h-[100px]"></canvas>
                      </div>
                      <div class="flex flex-wrap justify-between items-center gap-2 text-xs">
                        <button type="button" id="btn-clear-payslip-sig" class="touch-target px-2.5 py-1 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg font-medium inline-flex items-center gap-1">
                          ${ICONS.refresh}
                          <span>Limpiar</span>
                        </button>
                        <button type="button" id="btn-save-payslip-sig" class="touch-target px-3.5 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-bold rounded-lg">
                          Confirmar y Sellar Recibo
                        </button>
                      </div>
                    ` : `
                      <p class="text-xs text-slate-600">El colaborador debe firmar desde su portal personal.</p>
                    `}
                  </div>
                `}
              </div>
            </div>

            <!-- Leyenda Legal de Cierre -->
            <p class="text-xs text-slate-600 text-center pt-2">
              El presente recibo se emite en formato digital conforme a la Resolución MTEySS 346/2019 y la Ley 20.744 de Contrato de Trabajo. Constancia de pago acreditada mediante depósito bancario oficial (Art. 124 LCT).
            </p>
          </div>
        </div>
      </div>
    `);

    if (ps.status !== 'SIGNED' && canSign) {
      const canvas = document.getElementById('payslip-signature-canvas');
      if (canvas) {
        const pad = new DigitalSignaturePad(canvas, { strokeColor: '#1e3a8a', lineWidth: 2.5 });

        const clearBtn = document.getElementById('btn-clear-payslip-sig');
        if (clearBtn) {
          clearBtn.addEventListener('click', () => pad.clear());
        }

        const saveBtn = document.getElementById('btn-save-payslip-sig');
        if (saveBtn) {
          saveBtn.addEventListener('click', async () => {
            if (pad.isEmpty()) {
              Notifier.showToast('Debe firmar en el recuadro antes de confirmar', 'warning');
              return;
            }

            const dataUrl = pad.toDataURL();
            const now = new Date().toISOString();
            const hash = await DigitalSignaturePad.computeForensicHash(dataUrl, ps.employeeId, now);

            store.signPayslip(ps.payrollId, ps.id, {
              signature: dataUrl,
              signatureHash: hash,
              ipAddress: null
            });

            Notifier.showToast('Recibo de sueldo firmado y sellado con éxito', 'success');
            this.renderViewPayslipModal(container, ps.id);
          });
        }
      }
    }
  }

  renderPortalTab() {
    const session = store.getSession();
    const currentEmp = store.employees.find(e => e.id === session?.employeeId);

    if (!currentEmp) {
      return `<div class="p-8 text-center text-slate-600">No se encontró el legajo correspondiente a esta sesión.</div>`;
    }

    const allCourses = store.getCourses();
    const myCourses = allCourses.filter(c => (c.participants || []).some(p => p.employeeId === currentEmp.id));
    const compliance = TrainingEngine.evaluateEmployeeCompliance(currentEmp, allCourses, store);
    const myEppDeliveries = store.getEppDeliveriesByEmployee(currentEmp.id);
    const myLeaves = store.getLeavesByEmployee(currentEmp.id);
    const vacBalance = LeaveEngine.calculateVacationBalance(currentEmp, myLeaves, new Date().getFullYear());
    const myPayslips = store.getPayslips();

    return `
      <div class="max-w-2xl mx-auto space-y-6">
        <div class="bg-slate-900 text-white p-5 sm:p-6 rounded-xl flex flex-wrap justify-between items-center gap-4">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 rounded-lg bg-blue-700 flex items-center justify-center text-white shrink-0">
              ${ICONS.usersLg}
            </div>
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-slate-200">Portal del Colaborador${currentEmp.isDemo ? ' [DEMO]' : ''}</p>
              <h1 class="text-2xl font-bold mt-0.5">${Sanitizer.escapeHTML(currentEmp.firstName + ' ' + currentEmp.lastName)}</h1>
              <p class="text-xs text-slate-200">${Sanitizer.escapeHTML(currentEmp.role)} | DNI: ${Sanitizer.escapeHTML(currentEmp.dni)}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-action="toggle-theme" data-theme-toggle class="touch-target inline-flex items-center justify-center p-2 bg-white/10 hover:bg-white/20 text-white rounded-lg border border-white/20" aria-label="Cambiar tema claro u oscuro" aria-pressed="false">
              ${ICONS.moon}
            </button>
            <button type="button" data-action="logout" class="touch-target px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold border border-white/20">
              Cerrar Sesión
            </button>
          </div>
        </div>

        <div class="bg-white rounded-xl p-5 border border-slate-200">
          <div class="flex justify-between items-center mb-2">
            <h2 class="font-bold text-slate-900 text-sm">Cumplimiento de Cursos de mi Puesto</h2>
            <span class="text-sm font-bold text-blue-700 tabular-nums">${compliance.complianceRate}%</span>
          </div>
          <div class="w-full bg-slate-200 rounded-full h-3 overflow-hidden" role="progressbar" aria-valuenow="${compliance.complianceRate}" aria-valuemin="0" aria-valuemax="100" aria-label="Porcentaje de cumplimiento de cursos">
            <div id="portal-compliance-bar" data-progress-width="${compliance.complianceRate}" class="bg-blue-700 h-3 rounded-full transition-all duration-300"></div>
          </div>
        </div>

        <section class="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
          <h2 class="font-bold text-slate-900 text-base">Mis Cursos Programados</h2>
          <div class="divide-y divide-slate-100">
            ${myCourses.length > 0 ? myCourses.map(c => `
              <div class="py-3 first:pt-0 last:pb-0 flex flex-wrap justify-between items-center gap-3">
                <div>
                  <p class="font-semibold text-sm text-slate-900">${Sanitizer.escapeHTML(c.title)}</p>
                  <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(c.date)} | Docente: ${Sanitizer.escapeHTML(c.instructorName)}</p>
                </div>
                <button type="button" data-action="open-modal-sign-course" data-course-id="${c.id}" data-participant-id="${currentEmp.id}" class="touch-target px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5">
                  ${ICONS.pen}
                  <span>Firmar Asistencia</span>
                </button>
              </div>
            `).join('') : '<p class="text-xs text-slate-600 py-2">No tiene cursos pendientes asignados actualmente.</p>'}
          </div>
        </section>

        <section class="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <h2 class="font-bold text-slate-900 text-base">Mis Habilitaciones y Carnets</h2>
            <button type="button" data-action="open-modal-add-cred" data-id="${currentEmp.id}" class="touch-target px-2.5 py-1 text-xs text-blue-700 font-semibold hover:underline">+ Subir Foto de Carnet Renovado</button>
          </div>
          <div class="divide-y divide-slate-100">
            ${(currentEmp.credentials || []).map(c => {
              const evalRes = ExpirationEngine.evaluateDate(c.expirationDate);
              return `
                <div class="py-3 first:pt-0 last:pb-0 flex flex-wrap justify-between items-center gap-3">
                  <div>
                    <p class="text-sm font-bold text-slate-900">${Sanitizer.escapeHTML(c.customLabel || c.type)}</p>
                    <p class="text-xs text-slate-600">Categorías: ${Sanitizer.escapeHTML((c.categories || []).join(', ') || 'N/A')}</p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    ${c.attachment ? `
                      <button type="button" data-action="view-document" data-doc-url="${Sanitizer.sanitizeURL(c.attachment)}" data-doc-title="${Sanitizer.escapeHTML(c.customLabel || 'Carnet')}" class="touch-target px-2.5 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded-lg text-xs font-bold inline-flex items-center gap-1">
                        ${ICONS.eye}
                        <span>Ver Comprobante</span>
                      </button>
                    ` : ''}
                    <span class="${evalRes.status.badgeClass}">
                      ${Sanitizer.escapeHTML(evalRes.status.label)} (${evalRes.formattedDate})
                    </span>
                  </div>
                </div>
              `;
            }).join('') || '<p class="text-xs text-slate-600 py-2">Sin carnets registrados.</p>'}
          </div>
        </section>

        <!-- Dotación de EPP del Colaborador -->
        <section class="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <h2 class="font-bold text-slate-900 text-base">Mi Dotación de EPP (Res. SRT 299/11)</h2>
            <span class="text-xs font-semibold text-slate-600">Recambios y firmas conformadas</span>
          </div>
          <div class="divide-y divide-slate-100">
            ${myEppDeliveries.length > 0 ? myEppDeliveries.map(d => {
              const evalRes = d.expirationDate ? ExpirationEngine.evaluateDate(d.expirationDate) : null;
              return `
                <div class="py-3 first:pt-0 last:pb-0 flex flex-wrap justify-between items-center gap-3">
                  <div>
                    <p class="text-sm font-bold text-slate-900">${Sanitizer.escapeHTML(d.eppName)}</p>
                    <p class="text-xs text-slate-600">${Sanitizer.escapeHTML(d.brandModel)} | ${Sanitizer.escapeHTML(d.standard)}</p>
                    <p class="text-xs text-slate-600 tabular-nums">Entregado: ${Sanitizer.escapeHTML(d.deliveryDate)} | Cantidad: ${d.quantity}</p>
                  </div>
                  <div class="text-right space-y-1">
                    ${evalRes ? `
                      <span class="${evalRes.status.badgeClass}">
                        ${Sanitizer.escapeHTML(evalRes.status.label)}
                      </span>
                      <span class="text-xs text-slate-600 block tabular-nums">Vence: ${evalRes.formattedDate}</span>
                    ` : ''}
                    <span class="text-xs text-emerald-800 font-bold block">Recepción Firmada</span>
                  </div>
                </div>
              `;
            }).join('') : '<p class="text-xs text-slate-600 py-2">Sin registros de entrega de EPP.</p>'}
          </div>
        </section>

        <!-- Mis Vacaciones y Licencias -->
        <section class="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h2 class="font-bold text-slate-900 text-base">Mis Vacaciones y Licencias</h2>
              <p class="text-xs text-slate-600">Saldos anuales y solicitudes registradas</p>
            </div>
            <button type="button" data-action="open-modal-request-leave" class="touch-target px-2.5 py-1 text-xs text-blue-700 font-semibold hover:underline">+ Solicitar Licencia</button>
          </div>
          <div class="p-3 rounded-lg bg-blue-50 border border-blue-200 flex flex-wrap justify-between items-center gap-2 text-xs text-slate-800">
            <span>Saldo Vacaciones ${vacBalance.year}: <strong>${vacBalance.remainingDays} días</strong> restantes</span>
            <span class="text-slate-700">Gozados: ${vacBalance.takenDays} de ${vacBalance.totalEntitledDays} d.</span>
          </div>
          <div class="divide-y divide-slate-100">
            ${myLeaves.length > 0 ? myLeaves.map(l => {
              const t = LEAVE_TYPES[l.type] || { label: l.type };
              const s = LEAVE_STATUS[l.status] || { label: l.status, badgeClass: 'bg-slate-200 text-slate-800' };
              return `
                <div class="py-3 first:pt-0 last:pb-0 flex flex-wrap justify-between items-center gap-2 text-xs">
                  <div>
                    <p class="font-semibold text-slate-900">${Sanitizer.escapeHTML(t.label)} (${l.days} días)</p>
                    <p class="text-slate-600 tabular-nums">${Sanitizer.escapeHTML(l.startDate)} al ${Sanitizer.escapeHTML(l.endDate)}</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${s.badgeClass}">${Sanitizer.escapeHTML(s.label)}</span>
                    ${l.status === 'PENDING' ? `
                      <button type="button" data-action="delete-leave" data-id="${l.id}" class="touch-target inline-flex items-center justify-center p-2 text-slate-600 hover:text-red-700 rounded-lg" aria-label="Cancelar solicitud de licencia" title="Cancelar Solicitud">
                        ${ICONS.x}
                      </button>
                    ` : ''}
                  </div>
                </div>
              `;
            }).join('') : '<p class="text-xs text-slate-600 py-2">Sin solicitudes de licencia registradas.</p>'}
          </div>
        </section>

        <!-- Mis Recibos de Sueldo y Firma Digital -->
        <section class="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h2 class="font-bold text-slate-900 text-base">Mis Recibos de Sueldo y Firma Digital</h2>
              <p class="text-xs text-slate-600">Conformidad electrónica (Art. 140 LCT y Res. MTEySS 346/2019)</p>
            </div>
          </div>
          <div class="divide-y divide-slate-100">
            ${myPayslips.length > 0 ? myPayslips.map(ps => {
              const isSigned = ps.status === 'SIGNED';
              return `
                <div class="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-bold text-slate-900 text-sm">${Sanitizer.escapeHTML(ps.periodStr)}</span>
                      <span class="px-2.5 py-0.5 rounded-full text-xs font-bold ${isSigned ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-amber-100 text-amber-950 border border-amber-300'}">
                        ${isSigned ? 'Firmado Conforme' : 'Pendiente de Firma'}
                      </span>
                    </div>
                    <p class="text-xs text-slate-700 mt-0.5 tabular-nums">Neto a Cobrar: <strong class="text-emerald-800 font-mono">$${ps.totalNeto.toLocaleString('es-AR')}</strong> | Depósito: ${Sanitizer.escapeHTML(ps.depositDate)}</p>
                    ${isSigned && ps.signedAt ? `
                      <p class="text-xs text-slate-600 tabular-nums">Rúbrica: ${new Date(ps.signedAt).toLocaleDateString('es-AR')} | Hash SHA-256 verificado</p>
                    ` : ''}
                  </div>
                  <button type="button" data-action="open-modal-view-payslip" data-id="${ps.id}" class="touch-target px-3.5 py-2 ${isSigned ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300' : 'bg-blue-700 hover:bg-blue-800 text-white font-bold'} rounded-lg text-xs transition shrink-0 inline-flex items-center gap-1.5">
                    ${isSigned ? ICONS.eye : ICONS.pen}
                    <span>${isSigned ? 'Ver Recibo' : 'Revisar y Firmar'}</span>
                  </button>
                </div>
              `;
            }).join('') : '<p class="text-xs text-slate-600 py-2">No hay recibos de sueldo emitidos todavía.</p>'}
          </div>
        </section>
      </div>
    `;
  }

  renderReportsTab() {
    return `
      <div class="space-y-6">
        <div>
          <h1 class="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Centro de Informes y Exportación CSV</h1>
          <p class="text-xs text-slate-600 mt-0.5">Descargue registros con codificación UTF-8 BOM para apertura nativa en Microsoft Excel sin dependencias externas.</p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div class="bg-white rounded-xl p-5 border border-slate-200 flex flex-col justify-between space-y-4">
            <div class="space-y-2">
              <div class="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">${ICONS.clipboardLg}</div>
              <h2 class="font-bold text-slate-900 text-base">Nómina Integral de Personal</h2>
              <p class="text-xs text-slate-600">Exporta colaboradores con datos de contacto, puestos y el desglose de habilidades previas y actuales.</p>
            </div>
            <button type="button" data-action="export-employees-csv" class="touch-target w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold">
              Descargar CSV Nómina
            </button>
          </div>

          <div class="bg-white rounded-xl p-5 border border-slate-200 flex flex-col justify-between space-y-4">
            <div class="space-y-2">
              <div class="w-10 h-10 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center">${ICONS.alertTriangleLg}</div>
              <h2 class="font-bold text-slate-900 text-base">Auditoría de Vencimientos</h2>
              <p class="text-xs text-slate-600">Listado oficial de carnets de conducir y libretas sanitarias clasificados por severidad de vencimiento.</p>
            </div>
            <button type="button" data-action="export-audit-csv" class="touch-target w-full py-2 px-3 bg-amber-800 hover:bg-amber-900 text-white rounded-lg text-xs font-bold">
              Descargar Semáforo CSV
            </button>
          </div>

          <div class="bg-white rounded-xl p-5 border border-slate-200 flex flex-col justify-between space-y-4">
            <div class="space-y-2">
              <div class="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">${ICONS.shieldLg}</div>
              <h2 class="font-bold text-slate-900 text-base">Planilla Oficial EPP (SRT 299/11)</h2>
              <p class="text-xs text-slate-600">Constancias oficiales de entrega de EPP con marcas, certificaciones IRAM/Sello S y sellado de firmas.</p>
            </div>
            <button type="button" data-action="export-srt299-csv" class="touch-target w-full py-2 px-3 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold">
              Descargar Planilla SRT CSV
            </button>
          </div>

          <div class="bg-white rounded-xl p-5 border border-slate-200 flex flex-col justify-between space-y-4">
            <div class="space-y-2">
              <div class="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">${ICONS.printer}</div>
              <h2 class="font-bold text-slate-900 text-base">Impresión Limpia para Inspección</h2>
              <p class="text-xs text-slate-600">Imprima en papel o guarde en PDF sin elementos de navegación ni botones (@media print).</p>
            </div>
            <button type="button" data-action="print-window" class="touch-target w-full py-2 px-3 bg-blue-700 hover:bg-blue-800 text-white rounded-lg text-xs font-bold">
              Imprimir / Guardar en PDF
            </button>
          </div>
        </div>

        <div class="p-5 bg-white rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-4">
          <div>
            <h2 class="font-bold text-base text-slate-900">Administración de la Bóveda Local</h2>
            <p class="text-xs text-slate-600">Purgar registros almacenados o restaurar datos iniciales de demostración.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-action="purge-demo" class="touch-target px-3.5 py-2 bg-red-100 text-red-900 hover:bg-red-200 border border-red-300 text-xs font-semibold rounded-lg">
              Purgar Base
            </button>
            <button type="button" data-action="restore-demo" class="touch-target px-3.5 py-2 bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300 text-xs font-semibold rounded-lg">
              Restaurar Demo
            </button>
          </div>
        </div>
      </div>
    `;
  }

  postRenderBindings() {
    const progressEl = document.getElementById('portal-compliance-bar');
    if (progressEl) {
      const pct = Number(progressEl.getAttribute('data-progress-width')) || 0;
      progressEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }

    if (this.currentTab === 'skills') {
      const freeTextInput = document.getElementById('hunter-free-text');
      const sourceSelect = document.getElementById('hunter-source-filter');
      const levelSelect = document.getElementById('hunter-level-filter');
      const resultsContainer = document.getElementById('hunter-results');

      const executeSearch = () => {
        if (!resultsContainer) return;
        const text = freeTextInput ? freeTextInput.value : '';
        const source = sourceSelect ? sourceSelect.value : 'ALL';
        const minLvl = levelSelect ? Number(levelSelect.value) : 1;

        const results = SkillsEngine.searchTalent(store.getEmployees(), {
          freeText: text,
          sourceFilter: source,
          minLevel: minLvl
        });

        if (results.length === 0) {
          Sanitizer.renderTemplate(resultsContainer, `
            <div class="col-span-1 md:col-span-2 p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-600 text-sm space-y-2">
              <div class="w-10 h-10 rounded-lg bg-slate-100 text-slate-700 mx-auto flex items-center justify-center">${ICONS.search}</div>
              <p class="font-semibold text-slate-800">No se encontraron colaboradores con las habilidades solicitadas</p>
              <p class="text-xs text-slate-600">Pruebe reduciendo el nivel mínimo o limpiando la búsqueda.</p>
            </div>
          `);
          return;
        }

        const cardsHtml = results.map(r => {
          const emp = r.employee;
          const skillsList = r.matchedSkills.map(s => `
            <div class="py-2.5 text-xs flex flex-wrap justify-between items-center gap-2">
              <div>
                <span class="font-bold text-slate-900">${Sanitizer.escapeHTML(s.name)}</span>
                <span class="px-2 py-0.5 rounded text-xs font-semibold ${s.source === 'PREVIOUS_EXPERIENCE' ? 'bg-teal-100 text-teal-900' : 'bg-blue-100 text-blue-900'} ml-1.5">
                  ${s.source === 'PREVIOUS_EXPERIENCE' ? 'Experiencia Previa' : 'Puesto Actual'}
                </span>
                ${s.notes ? `<p class="text-xs text-slate-600 mt-0.5">${Sanitizer.escapeHTML(s.notes)}</p>` : ''}
              </div>
              <span class="px-2 py-1 rounded text-xs font-bold ${SKILL_LEVELS[s.level]?.badgeClass || 'bg-slate-200 text-slate-800'}">
                Nivel ${s.level}
              </span>
            </div>
          `).join('');

          return `
            <article class="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div class="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <h2 class="text-base font-bold text-slate-900">${Sanitizer.escapeHTML(emp.firstName + ' ' + emp.lastName)}</h2>
                  <p class="text-xs text-blue-700 font-semibold">${Sanitizer.escapeHTML(emp.role)} | ${Sanitizer.escapeHTML(emp.department)}</p>
                  <p class="text-xs text-slate-600">Contacto: ${Sanitizer.escapeHTML(emp.phone || emp.email)}</p>
                </div>
                <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-900">
                  ${r.matchScore}% Coincidencia
                </span>
              </div>
              <div class="pt-3 border-t border-slate-200 space-y-1">
                <h3 class="text-xs font-bold uppercase tracking-wider text-slate-700">Habilidades Compatibles:</h3>
                <div class="divide-y divide-slate-100">
                  ${skillsList}
                </div>
              </div>
            </article>
          `;
        }).join('');

        Sanitizer.renderTemplate(resultsContainer, cardsHtml);
      };

      if (freeTextInput) freeTextInput.addEventListener('input', executeSearch);
      if (sourceSelect) sourceSelect.addEventListener('change', executeSearch);
      if (levelSelect) levelSelect.addEventListener('change', executeSearch);

      executeSearch();
    }
  }
}

export const app = new AppController();
if (typeof window !== 'undefined') {
  window.app = app;
  window.store = store;
  window.addEventListener('DOMContentLoaded', () => {
    app.init();
  });
}

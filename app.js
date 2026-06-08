import { initializeApp } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-app.js";
import { getDatabase, ref, onValue, set, push, update, remove, runTransaction, get } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-database.js";

// Configuration injectée automatiquement depuis ton fichier google-services.json
const firebaseConfig = {
    apiKey: "AIzaSyDZhGZytrSMD0JzfZqHZHrdEUOry5Lr2Wo",
    authDomain: "institut-422dd.firebaseapp.com",
    databaseURL: "https://institut-422dd-default-rtdb.firebaseio.com",
    projectId: "institut-422dd",
    storageBucket: "institut-422dd.firebasestorage.app",
    messagingSenderId: "391250601296",
    appId: "1:391250601296:android:97c7575ac4af6641033855"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

// === NAVIGATION ENTRE LES ONGLETS ===
const tabs = [
    { btn: 'btn-tab-stats', sec: 'section-stats', title: 'Tableau de Bord Économique' },
    { btn: 'btn-tab-users', sec: 'section-users', title: 'Gestion des Utilisateurs' },
    { btn: 'btn-tab-payments', sec: 'section-payments', title: 'Suivi des Demandes de Recharges' },
    { btn: 'btn-tab-formations', sec: 'section-formations', title: 'Catalogue des Formations' },
    { btn: 'btn-tab-services', sec: 'section-services', title: 'Catalogue des Services' },
    { btn: 'btn-tab-notifications', sec: 'section-notifications', title: 'Diffuser un message push' },
    { btn: 'btn-tab-archives', sec: 'section-archives', title: 'Historique et Archives des Actions' },
    { btn: 'btn-tab-settings', sec: 'section-settings', title: 'Configuration Générale Application' }
];

tabs.forEach(tab => {
    document.getElementById(tab.btn).addEventListener('click', () => {
        tabs.forEach(t => {
            document.getElementById(t.btn).classList.remove('active-tab');
            document.getElementById(t.sec).classList.add('hidden-section');
        });
        document.getElementById(tab.btn).classList.add('active-tab');
        document.getElementById(tab.sec).classList.remove('hidden-section');
        document.getElementById('main-title').innerText = tab.title;
    });
});

// ================= MODULE COMPTEURS STATISTIQUES =================
const sUsers = document.getElementById('stat-users-count');
const sPayments = document.getElementById('stat-payments-count');
const sRevenue = document.getElementById('stat-revenue-count');
const sFormations = document.getElementById('stat-formations-count');
const sServices = document.getElementById('stat-services-count');

onValue(ref(db, 'Users'), (snap) => { sUsers.innerText = snap.exists() ? snap.size : 0; });
onValue(ref(db, 'Formations'), (snap) => { sFormations.innerText = snap.exists() ? snap.size : 0; });
onValue(ref(db, 'Services'), (snap) => { sServices.innerText = snap.exists() ? snap.size : 0; });

onValue(ref(db, 'Payments'), (snapshot) => {
    if (snapshot.exists()) {
        sPayments.innerText = snapshot.size;
        let cumulativeSum = 0;
        snapshot.forEach((child) => {
            const val = child.val();
            if (val && val.amount) {
                try { cumulativeSum += parseInt(val.amount, 10); } catch(e) {}
            }
        });
        sRevenue.innerText = cumulativeSum.toLocaleString('fr-FR') + " FCFA";
    } else {
        sPayments.innerText = "0";
        sRevenue.innerText = "0 FCFA";
    }
});

// ================= MODULE UTILISATEURS =================
let usersDataCache = [];
const usersTableBody = document.getElementById('web-users-table-body');
onValue(ref(db, 'Users'), (snapshot) => {
    usersDataCache = [];
    if (snapshot.exists()) {
        snapshot.forEach((child) => {
            const u = child.val();
            const name = u.name ? u.name : (u.user_id ? "ID: " + u.user_id : "Anonyme");
            const email = u.email ? u.email : "Aucun e-mail";
            const balance = u.balance ? parseInt(u.balance, 10) : 0;
            usersDataCache.push({ uid: child.key, name, email, balance });
        });
        renderUsers(usersDataCache);
    }
});
function renderUsers(arr) {
    usersTableBody.innerHTML = "";
    arr.forEach(user => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="p-4 pl-6 font-semibold text-slate-800">${user.name}</td>
            <td class="p-4 text-slate-500">${user.email}</td>
            <td class="p-4 font-bold text-pink-500">${user.balance} FCFA</td>
            <td class="p-4 text-center space-x-2">
                <button class="bg-pink-100 text-pink-700 text-xs px-3 py-1.5 rounded-lg font-bold" onclick="window.manualAddFunds('${user.uid}', ${user.balance})">Action</button>
                <button class="bg-red-50 text-red-600 text-xs px-3 py-1.5 rounded-lg font-bold" onclick="window.manualDeleteUser('${user.uid}')">Supprimer</button>
            </td>`;
        usersTableBody.appendChild(tr);
    });
}
document.getElementById('search-user').addEventListener('input', (e) => {
    const txt = e.target.value.toLowerCase();
    renderUsers(usersDataCache.filter(u => u.name.toLowerCase().includes(txt)));
});
window.manualAddFunds = (uid, current) => {
    const val = prompt("Montant à créditer au solde :");
    if (val && !isNaN(parseInt(val, 10))) set(ref(db, `Users/${uid}/balance`), current + parseInt(val, 10));
};
window.manualDeleteUser = (uid) => { if (confirm("Supprimer définitivement cet utilisateur ?")) remove(ref(db, `Users/${uid}`)); };

// ================= MODULE DEMANDES DE PAIEMENT =================
const paymentsTableBody = document.getElementById('web-payments-table-body');
onValue(ref(db, 'Payments'), (snapshot) => {
    paymentsTableBody.innerHTML = "";
    if (snapshot.exists()) {
        snapshot.forEach((child) => {
            const p = child.val(); const key = child.key;
            let badge = `<span class="bg-amber-100 text-amber-700 font-bold px-2.5 py-1 rounded-full text-xs">En attente</span>`;
            if (p.status === "approved") badge = `<span class="bg-emerald-100 text-emerald-700 font-bold px-2.5 py-1 rounded-full text-xs">Validé</span>`;
            if (p.status === "rejected") badge = `<span class="bg-red-100 text-red-700 font-bold px-2.5 py-1 rounded-full text-xs">Refusé</span>`;
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="p-4 pl-6 text-slate-600 font-mono text-xs">${p.uid || 'Inconnu'}</td>
                <td class="p-4 font-medium text-slate-700">${p.number || 'Non spécifié'}</td>
                <td class="p-4 font-bold text-slate-900">${parseInt(p.amount||0, 10).toLocaleString('fr-FR')} FCFA</td>
                <td class="p-4">${badge}</td>
                <td class="p-4 text-center space-x-2">
                    ${p.status === 'pending' ? `
                        <button class="bg-emerald-500 text-white text-xs px-3 py-1.5 rounded-lg font-bold" onclick="window.processPayment('${key}','${p.uid}',${p.amount},true)">Accepter</button>
                        <button class="bg-red-500 text-white text-xs px-3 py-1.5 rounded-lg font-bold" onclick="window.processPayment('${key}','${p.uid}',${p.amount},false)">Refuser</button>
                    ` : `<span class="text-xs text-slate-400 italic">Clôturé</span>`}
                </td>`;
            paymentsTableBody.appendChild(tr);
        });
    }
});
window.processPayment = (key, uid, amount, isApproved) => {
    if (isApproved) {
        set(ref(db, `Payments/${key}/status`), "approved").then(() => {
            runTransaction(ref(db, `Users/${uid}/balance`), (current) => (current || 0) + parseInt(amount, 10));
        });
    } else {
        if (confirm("Refuser cette demande de recharge ?")) set(ref(db, `Payments/${key}/status`), "rejected");
    }
};

// ================= MODULE FORMATIONS & SERVICES =================
const formationsGrid = document.getElementById('formations-grid');
const servicesGrid = document.getElementById('services-grid');
const editorModal = document.getElementById('editor-modal');
const mTitle = document.getElementById('modal-editor-title'); const fKey = document.getElementById('form-key'); const fModeType = document.getElementById('form-mode-type');
const fIcon = document.getElementById('form-icon'); const fNumber = document.getElementById('form-number'); const fTitle = document.getElementById('form-title');
const fDesc = document.getElementById('form-desc'); const fPrice = document.getElementById('form-price'); const fLink = document.getElementById('form-link');

onValue(ref(db, 'Formations'), (snapshot) => {
    formationsGrid.innerHTML = "";
    if (snapshot.exists()) {
        snapshot.forEach((child) => {
            const k = child.key; const i = child.val();
            const div = document.createElement('div');
            div.className = "bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col justify-between space-y-4";
            div.innerHTML = `<div><div class="text-3xl">${i.icon || '📚'}</div><h3 class="text-lg font-bold text-slate-800">${i.title || 'Sans Titre'}</h3><p class="text-slate-500 text-xs line-clamp-2">${i.description || ''}</p><p class="text-pink-500 font-extrabold text-sm">${i.price || '0'} FCFA</p></div>
                <div class="flex space-x-2 pt-2 border-t border-slate-50">
                    <button class="flex-1 bg-slate-100 text-slate-700 text-xs py-2 rounded-xl font-bold" onclick="window.openEditor('formation', false, '${k}', '${i.icon||'📚'}', '${i.title||''}', '${i.description||''}', '${i.price||0}', '${i.link||''}', '')">Modifier</button>
                    <button class="bg-red-50 text-red-600 text-xs px-4 py-2 rounded-xl font-bold" onclick="window.deleteItem('Formations', '${k}')">Supprimer</button>
                </div>`;
            formationsGrid.appendChild(div);
        });
    }
});
onValue(ref(db, 'Services'), (snapshot) => {
    servicesGrid.innerHTML = "";
    if (snapshot.exists()) {
        snapshot.forEach((child) => {
            const k = child.key; const i = child.val();
            const div = document.createElement('div');
            div.className = "bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col justify-between space-y-4";
            div.innerHTML = `<div><div class="text-3xl">${i.icon || '💼'}</div><h3 class="text-lg font-bold text-slate-800">${i.title || 'Sans Titre'}</h3><p class="text-slate-500 text-xs line-clamp-2">${i.description || ''}</p><p class="text-pink-500 font-extrabold text-sm">${i.price || '0'} FCFA</p></div>
                <div class="flex space-x-2 pt-2 border-t border-slate-50">
                    <button class="flex-1 bg-slate-100 text-slate-700 text-xs py-2 rounded-xl font-bold" onclick="window.openEditor('service', false, '${k}', '${i.icon||'💼'}', '${i.title||''}', '${i.description||''}', '${i.price||0}', '${i.link||''}', '${i.number||''}')">Modifier</button>
                    <button class="bg-red-50 text-red-600 text-xs px-4 py-2 rounded-xl font-bold" onclick="window.deleteItem('Services', '${k}')">Supprimer</button>
                </div>`;
            servicesGrid.appendChild(div);
        });
    }
});
document.getElementById('btn-open-add-formation').addEventListener('click', () => window.openEditor('formation', true));
document.getElementById('btn-open-add-service').addEventListener('click', () => window.openEditor('service', true));
window.openEditor = (type, isNew, key='', icon='', title='', desc='', price=0, link='', number='') => {
    fModeType.value = type; fKey.value = isNew ? "" : key;
    mTitle.innerText = isNew ? "Ajouter un élément" : "Modifier l'élément";
    fIcon.value = icon; fTitle.value = title; fDesc.value = desc; fPrice.value = price; fLink.value = link; fNumber.value = number;
    editorModal.classList.remove('hidden-section');
};
function closeEditor() { editorModal.classList.add('hidden-section'); }
document.getElementById('btn-close-modal').addEventListener('click', closeEditor);
document.getElementById('btn-cancel-modal').addEventListener('click', closeEditor);
document.getElementById('btn-save-modal').addEventListener('click', () => {
    const type = fModeType.value; const node = type === 'formation' ? 'Formations' : 'Services'; const key = fKey.value;
    const map = { title: fTitle.value, description: fDesc.value, price: fPrice.value, link: fLink.value, icon: fIcon.value };
    if (type === 'service') map.number = fNumber.value;
    if (key === "") set(push(ref(db, node)), map).then(() => { closeEditor(); });
    else update(ref(db, `${node}/${key}`), map).then(() => { closeEditor(); });
});
window.deleteItem = (node, key) => { if (confirm("Supprimer ?")) remove(ref(db, `${node}/${key}`)); };

// ================= MODULE NOTIFICATIONS =================
const notifTitleInput = document.getElementById('notif-title'); const notifMessageInput = document.getElementById('notif-message'); const btnSendNotif = document.getElementById('btn-send-notif');
btnSendNotif.addEventListener('click', () => {
    const t = notifTitleInput.value.trim(); const m = notifMessageInput.value.trim();
    if (t === "" || m === "") return alert("Champs vides.");
    btnSendNotif.disabled = true;
    get(ref(db, 'Users')).then((snapshot) => {
        if (snapshot.exists()) {
            snapshot.forEach((child) => {
                set(push(ref(db, 'Notifications')), { uid: child.key, title: t, message: m, date: String(Date.now()) });
            });
            alert("Notification envoyée à tous !");
            notifTitleInput.value = ""; notifMessageInput.value = "";
        }
        btnSendNotif.disabled = false;
    });
});

// ================= MODULE ARCHIVES =================
const archivesTableBody = document.getElementById('web-archives-table-body');
onValue(ref(db, 'Archives'), (snapshot) => {
    archivesTableBody.innerHTML = "";
    if (snapshot.exists()) {
        snapshot.forEach((child) => {
            const a = child.val(); const tr = document.createElement('tr');
            tr.innerHTML = `<td class="p-4 pl-6 font-semibold text-slate-700">${a.type || ''}</td><td class="p-4">${a.username || ''}</td><td class="p-4 font-bold">${a.amount || 0} FCFA</td><td class="p-4 text-slate-500">${a.date || ''}</td><td class="p-4"><span class="px-2 py-0.5 rounded bg-slate-100 text-xs font-bold">${a.status || ''}</span></td>`;
            archivesTableBody.appendChild(tr);
        });
    }
});

// ================= MODULE CONFIGURATION SYSTEME =================
const sAppNameInput = document.getElementById('settings-app-name');
const sEmailInput = document.getElementById('settings-email');
const sWhatsappInput = document.getElementById('settings-whatsapp');
const btnSaveSettings = document.getElementById('btn-save-settings');

get(ref(db, 'Settings')).then((snapshot) => {
    if (snapshot.exists()) {
        const data = snapshot.val();
        if (data.app_name) sAppNameInput.value = data.app_name;
        if (data.contact_email) sEmailInput.value = data.contact_email;
        if (data.whatsapp) sWhatsappInput.value = data.whatsapp;
    }
}).catch(err => console.error("Erreur chargement paramètres: ", err));

btnSaveSettings.addEventListener('click', () => {
    const map = {
        app_name: sAppNameInput.value.trim(),
        contact_email: sEmailInput.value.trim(),
        whatsapp: sWhatsappInput.value.trim()
    };
    set(ref(db, 'Settings'), map)
        .then(() => alert("Paramètres système mis à jour avec succès !"))
        .catch(err => alert("Erreur lors de la sauvegarde : " + err.message));
});

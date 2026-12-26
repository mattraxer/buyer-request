const $ = selector => document.querySelector(selector)
const rubles = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0 })
const price = kopecks => rubles.format(kopecks / 100)

function element(tag, text, className = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

const steps = ['Заявка', 'Подбор', 'Сборка', 'Отгрузка']
const scenarios = [
  { step: 0, count: 0, title: 'Заявка принята', hint: 'Проверяем наличие у поставщиков.' },
  { step: 1, count: 3, title: 'Подбираем товары', hint: 'Уточняем цены и сроки. Дождитесь счёта.' },
  { step: 1, invoice: true, title: 'Выставлен счёт на 9 позиций', hint: 'Сверьте товары и цены перед оплатой. Итог заявки может вырасти после подбора последней позиции.' },
  { step: 2, invoice: true, paid: true, title: 'Собираем первую партию', hint: 'Оплата поступила. Сроки отгрузки указаны в таблице.' },
  { step: 3, invoice: true, paid: true, title: 'Отгрузили 9 позиций', hint: 'При получении сверьте товары со счётом.' }
]

function row(item, shipped) {
  const tr = document.createElement('tr')
  function cell(text, label) {
    const td = element('td', text)
    td.dataset.label = label
    tr.append(td)
    return td
  }
  const request = cell(item.clientName, 'В заявке')
  request.prepend(element('span', String(item.id).padStart(2, '0')))
  if (item.status === 'pending') {
    cell('', 'Предложение').append(element('b', 'В подборе', 'pending'))
    cell(item.quantity + ' ' + item.unit, 'Количество')
    cell('Цена и срок уточняются', 'Условия').colSpan = 3
  } else {
    cell(item.supplierName, 'Поставщик').append(element('small', item.supplierSku))
    cell(item.quantity + ' ' + item.unit, 'Количество')
    cell(price(item.unitPriceKopecks), 'Цена')
    cell(price(item.lineTotalKopecks), 'Сумма')
    cell(shipped ? 'Отгружено' : item.shippingEta || 'Уточняется', 'Отгрузка')
  }
  return tr
}

function show(order, state) {
  const items = order.items.map((item, index) =>
    index >= (state.count ?? order.processedCount) ? { ...item, status: 'pending' } : item)
  const matched = items.filter(item => item.status === 'matched')
  const pending = items.filter(item => item.status === 'pending')
  const total = matched.reduce((sum, item) => sum + item.lineTotalKopecks, 0)
  $('ol').replaceChildren(...steps.map((label, index) => {
    const name = index === 1 && state.invoice ? 'Счёт' : label
    const li = element('li', name, index < state.step ? 'done' : '')
    if (index === state.step) li.setAttribute('aria-current', 'step')
    li.prepend(element('i', index < state.step ? '✓' : index + 1))
    return li
  }))
  $('ol').setAttribute('aria-label', state.invoice ? 'Первая партия' : 'Заявка')
  const last = pending.length === 1 ? pending[0] : null
  $('#selection').textContent = last
    ? 'В подборе: ' + last.clientName + ', ' + last.quantity + ' ' + last.unit
    : 'Подобрано ' + matched.length + ' из ' + items.length
  $('#headline').textContent = state.title
  $('#action').textContent = state.hint
  $('#bill').textContent = state.invoice ? 'Счёт № ' + order.invoice.number : 'Счёт ещё не готов'
  $('#payment').textContent = state.paid ? 'Оплачен' : 'Не оплачен'
  $('#payment').hidden = !state.invoice
  $('#payment').className = state.paid ? 'paid' : 'pending'
  $('#amount').textContent = matched.length ? price(total) : 'Стоимость уточняется'
  $('#pdf').hidden = !state.invoice
  $('#pdf').href = order.invoice.filename
  $('#pdf').nextElementSibling.textContent = state.invoice
    ? 'Учебный счёт. Не предназначен для оплаты.'
    : 'Сумма предварительная. PDF появится вместе с предложением.'

  const filters = $('#filters')
  const groups = new Map([['Все', items], ['Подобраны', matched], ['В подборе', pending]])
  const search = $('#search')
  search.value = ''
  let active = 'Все'
  search.oninput = () => selectGroup(active)

  function selectGroup(label) {
    active = label
    for (const button of filters.children) {
      button.setAttribute('aria-pressed', button.dataset.group === label)
    }
    const query = search.value.trim().toLowerCase()
    const rows = groups.get(label).filter(item => {
      const names = [item.clientName]
      if (item.status === 'matched') names.push(item.supplierName, item.supplierSku)
      return names.some(name => name?.toLowerCase().includes(query))
    })
    $('#empty').hidden = rows.length > 0
    $('tbody').replaceChildren(...rows.map(item => row(item, state.step === 3)))
    $('footer').textContent = query ? 'Найдено: ' + rows.length : label === 'В подборе' || !matched.length
      ? 'Позиции без цены в итог не входят'
      : 'Итого по подобранным товарам ' + price(total)
  }

  filters.replaceChildren()
  for (const [label, rows] of groups) {
    const button = element('button', label + ' ' + rows.length)
    button.dataset.group = label
    button.disabled = !rows.length
    button.onclick = () => selectGroup(label)
    filters.append(button)
  }
  $('#remaining').textContent = 'Показать в заявке →'
  $('#remaining').hidden = !pending.length
  $('#remaining').onclick = () => {
    search.value = ''
    selectGroup('В подборе')
    filters.lastElementChild.focus({ preventScroll: true })
    $('article').scrollIntoView()
  }
  selectGroup('Все')
}

async function start() {
  const response = await fetch('./order.json')
  if (!response.ok) throw Error('Order unavailable')
  const order = await response.json()
  document.title = 'Заявка №' + order.number + ' | Гектор'
  $('h1').textContent = 'Заявка №' + order.number
  $('summary').textContent = order.payer.name + ' · Реквизиты'
  for (const [key, label] of Object.entries({inn:'ИНН', kpp:'КПП', address:'Адрес', email:'Почта'})) {
    $('dl').append(element('dt', label), element('dd', order.payer[key]))
  }
  const demo = $('#demo')
  const render = () => show(order, scenarios[demo.selectedIndex])
  demo.addEventListener('change', render)
  render()
  $('main').hidden = false
  $('#loading').remove()
}
start().catch(() => {
  $('#loading').textContent = 'Не удалось загрузить заявку. Проверьте соединение и обновите страницу.'
})

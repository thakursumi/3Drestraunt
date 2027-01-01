const dishes = {
  pizza:[
    ['Hot Honey',23,'Cup pepperoni, San Marzano tomato, fior di latte, basil and a drizzle of chili honey.','diavola'],
    ['Margherita',18,'San Marzano tomato, fior di latte, fresh basil and extra virgin olive oil.','margherita'],
    ['Funghi',22,'Roasted mushrooms, mozzarella, shaved pecorino, garlic and parsley.','funghi'],
    ['Marinara',15,'Crushed tomatoes, sliced garlic, oregano and extra virgin olive oil.','marinara'],
    ['Salsiccia',24,'Fennel sausage, roasted peppers, red onion, tomato and smoked provola.','salsiccia'],
    ['Bianca',21,'Whipped ricotta, fior di latte, pecorino, rosemary and lemon zest.','bianca']
  ],
  starters:[
    ['Burrata',16,'Creamy burrata, slow-roasted tomatoes, basil oil and warm focaccia.'],
    ['Arancini',13,'Crisp saffron risotto balls with melted mozzarella and a tomato dipping sauce.'],
    ['Little Gem',14,'Baby lettuces, lemon vinaigrette, toasted breadcrumbs and pecorino.'],
    ['Wood-fired olives',9,'Castelvetrano olives warmed with orange peel, rosemary and chili.']
  ],
  desserts:[
    ['Tiramisu',12,'Espresso-soaked ladyfingers, mascarpone cream and a dusting of cocoa.'],
    ['Olive oil cake',10,'Orange zest, whipped ricotta and candied citrus.'],
    ['Affogato',9,'A double shot of espresso poured over vanilla gelato.'],
    ['Lemon sorbet',8,'Fresh lemon sorbet with crushed raspberries and mint.']
  ],
  drinks:[
    ['House spritz',14,'Aperitivo, prosecco, sparkling water and a wheel of orange.'],
    ['Negroni',16,'London dry gin, Campari, sweet vermouth and orange peel.'],
    ['Montepulciano',13,'A glass of red from Abruzzo with dark cherry and soft tannins.'],
    ['Italian pilsner',9,'A crisp golden lager with a light herbal finish.'],
    ['Blood orange soda',6,'Sicilian blood orange, seltzer and a squeeze of lime. Alcohol-free.'],
    ['Espresso',4,'A double shot from our house blend.']
  ]
};
// Both the checkout and the server read this menu. All calculations use cents.
const catalog = Object.fromEntries(Object.entries(dishes).flatMap(([category, dishes]) =>
  dishes.map(([name, dollars, description, image], i) => {
    const id = image || name.toLowerCase().replaceAll(' ', '-');
    return [id, { id, name, price:dollars*100, description, image, category,
      pickup:category!=='drinks' || i>=4 }];
  })
));
function bill(lines) {
  const subtotal = lines.reduce((total, line) => total + line.price * line.qty, 0);
  const tax = Math.round(subtotal * 8875 / 100000);
  return {subtotal,tax,total:subtotal+tax};
}

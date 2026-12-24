export default function Signup({ city }) {
  return (
    <>
      <label>
        Name
        <input name="name" required />
      </label>
      <label>
        City
        <select name="city" defaultValue={city}>
          {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"].map(
            (c) => (
              <option key={c}>{c}</option>
            ),
          )}
        </select>
      </label>
      <label>
        Address
        <input name="address" required />
      </label>
      <label>
        Diet
        <select name="diet">
          {["veg", "jain", "eggetarian", "nonveg"].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <label>
        Allergens · comma separated
        <input name="allergens" placeholder="peanut, tree_nut" />
      </label>
      <label>
        Budget ₹
        <input
          type="number"
          min="1"
          name="budget"
          defaultValue="500"
          required
        />
      </label>
    </>
  );
}
